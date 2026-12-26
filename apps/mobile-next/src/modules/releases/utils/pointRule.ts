import { canPoint, type PointerRefusal, type PointerVerdict } from "@capuchoo/core";
import type { ServedChannel } from "@/domains/catalog/catalog.repository";
import type { Environment } from "@/shared/database/schema";
import { servedArtefact, type Artefact } from "./artefact";

export type PointBlock =
  | "flavour"
  | "current"
  | "unflavoured"
  | "platform"
  | "gate"
  | "strands"
  | "older"
  | "notLower"
  | "oldNumber"
  | "oldGate"
  | "signer"
  | "signerUnknown"
  | "other";

export interface PointQuestion {
  served: ServedChannel;
  artefact: Artefact;
  /** The app's first shared build number; null keeps every channel to its own flavour. */
  sharedBuildsFrom: number | null;
  rollback?: boolean;
}

const BLOCKS: Readonly<Record<PointerRefusal, PointBlock>> = {
  "other-app": "other",
  unflavoured: "unflavoured",
  "flavour-mismatch": "flavour",
  "platform-disabled": "platform",
  "not-on-base": "other",
  "native-gate": "gate",
  "strands-bundle": "strands",
  "downgrade-needs-rollback": "older",
  "rollback-not-lower": "notLower",
  "before-shared-numbers": "oldNumber",
  "signed-differently": "signer",
  "never-served-here": "other",
};

function verdictOf(
  { served, artefact, sharedBuildsFrom, rollback = false }: PointQuestion,
  environment: Environment,
): PointerVerdict {
  const { channel, native, bundle } = served;
  const { row } = artefact;
  const from = servedArtefact(served, artefact.kind);
  return canPoint({
    channel: {
      appId: channel.app_id,
      name: channel.name,
      environment,
      kind: channel.kind,
      androidEnabled: channel.android_enabled === 1,
      currentNativeCode: native?.version_code ?? null,
      currentSigningCert: native?.signing_cert_sha256 ?? null,
      currentBundleGate: bundle?.min_native_version ?? null,
      currentVersion: from
        ? {
            versionName: from.row.version_name,
            versionCode: from.kind === "native" ? from.row.version_code : null,
          }
        : null,
    },
    artefact: {
      appId: row.app_id,
      kind: artefact.kind === "native" ? "native" : "ota",
      platform: "android",
      flavour: row.flavour,
      versionName: row.version_name,
      versionCode: artefact.kind === "native" ? artefact.row.version_code : null,
      minNativeVersion: artefact.kind === "bundle" ? artefact.row.min_native_version : null,
      signingCert: artefact.kind === "native" ? artefact.row.signing_cert_sha256 : null,
    },
    sharedBuildsFrom,
    rollback,
    servedHere: rollback,
  });
}

/**
 * Whether the refusal rests on a row this phone does not have: the channel points at a build that
 * is not in the synced list, such as an iOS one. The server knows it, so the server answers.
 */
function guesses(reason: PointerRefusal, { served, artefact }: PointQuestion): boolean {
  const nativeMissing = served.channel.current_native_id !== null && !served.native;
  const bundleMissing = served.channel.current_bundle_id !== null && !served.bundle;
  if (reason === "native-gate") return nativeMissing;
  if (reason === "rollback-not-lower")
    return artefact.kind === "native" ? nativeMissing : bundleMissing;
  return false;
}

/**
 * Why a channel may not serve a build, or null when it may. An app that builds once for every
 * channel is judged by core's `canPoint`, the rule the server applies. Any other app, and any
 * server too old to say, keeps the one rule the phone has always checked: a channel serves its own
 * flavour. A rollback only ever goes to a build from the channel's own history.
 */
export function pointBlock(question: PointQuestion): PointBlock | null {
  const { served, artefact, sharedBuildsFrom } = question;
  const { channel } = served;
  const current =
    artefact.kind === "native" ? channel.current_native_id : channel.current_bundle_id;
  const { flavour } = artefact.row;

  if (sharedBuildsFrom === null || channel.environment === null) {
    if (flavour && channel.environment && flavour !== channel.environment) return "flavour";
    return current === artefact.row.id ? "current" : null;
  }
  if (current === artefact.row.id) return "current";

  const verdict = verdictOf(question, channel.environment);
  if (verdict.ok || guesses(verdict.reason, question)) return null;
  if (verdict.reason === "before-shared-numbers" && artefact.kind === "bundle") return "oldGate";
  if (
    verdict.reason === "signed-differently" &&
    artefact.kind === "native" &&
    !artefact.row.signing_cert_sha256
  )
    return "signerUnknown";
  return BLOCKS[verdict.reason];
}
