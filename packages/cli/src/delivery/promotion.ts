import { canPoint, promotedPointers, type PointerVerdict } from "@capuchoo/core";
import type { BundleArtefact, ChannelDetail, NativeArtefact } from "../services/wire.js";

export type PromotionScope = "both" | "ota" | "native";

export interface PromotionPlan {
  /** What moves; null for a kind the target serves already, or that was left out. */
  bundle: BundleArtefact | null;
  native: NativeArtefact | null;
  /** The first refusal the server would answer with, or null. */
  refusal: Extract<PointerVerdict, { ok: false }> | null;
}

/**
 * What promoting `source` to `target` would do, judged by the same rule the server applies. The
 * native build counts first, so a bundle that needs it is judged against the build it will run on.
 */
export function planPromotion(input: {
  source: ChannelDetail;
  target: ChannelDetail;
  only: PromotionScope;
  sharedFrom: number | null;
}): PromotionPlan {
  const { source, target, only, sharedFrom } = input;
  const pointers = promotedPointers(source, target, only);
  const native = pointers.nativeId ? source.current_native : null;
  const bundle = pointers.bundleId ? source.current_bundle : null;

  const verdict = (
    artefact: BundleArtefact | NativeArtefact,
    servedNative: NativeArtefact | null,
  ) => {
    const isNative = "version_code" in artefact;
    const current = isNative ? target.current_native : target.current_bundle;
    return canPoint({
      channel: {
        appId: target.app_id,
        name: target.name,
        environment: target.environment,
        kind: target.kind ?? "release",
        iosEnabled: target.ios_enabled,
        androidEnabled: target.android_enabled,
        currentNativeCode: servedNative?.version_code ?? null,
        currentSigningCert: servedNative?.signing_cert_sha256 ?? null,
        currentBundleGate: target.current_bundle?.min_native_version ?? null,
        currentVersion: current
          ? {
              versionName: current.version_name,
              versionCode: "version_code" in current ? current.version_code : null,
            }
          : null,
      },
      artefact: {
        appId: target.app_id,
        kind: isNative ? "native" : "ota",
        platform: artefact.platform,
        flavour: artefact.flavour,
        versionName: artefact.version_name,
        versionCode: isNative ? artefact.version_code : null,
        minNativeVersion: isNative ? null : artefact.min_native_version,
        signingCert: isNative ? artefact.signing_cert_sha256 : null,
      },
      sharedBuildsFrom: sharedFrom,
    });
  };

  const verdicts = [
    ...(native ? [verdict(native, target.current_native)] : []),
    ...(bundle ? [verdict(bundle, native ?? target.current_native)] : []),
  ];
  const refusal = verdicts.find(
    (result): result is Extract<PointerVerdict, { ok: false }> => !result.ok,
  );
  return { bundle, native, refusal: refusal ?? null };
}

const nameOf = (artefact: BundleArtefact | NativeArtefact): string =>
  "version_code" in artefact
    ? `${artefact.version_name} (build ${artefact.version_code})`
    : artefact.version_name;

/** The preview, one line per kind that moves: what the target serves now, and what it would. */
export function describePromotion(plan: PromotionPlan, target: ChannelDetail): string[] {
  const line = (
    label: string,
    from: BundleArtefact | NativeArtefact | null,
    to: BundleArtefact | NativeArtefact | null,
  ) => (to ? [`${label.padEnd(7)} ${from ? nameOf(from) : "nothing"} -> ${nameOf(to)}`] : []);
  return [
    ...line("native", target.current_native, plan.native),
    ...line("bundle", target.current_bundle, plan.bundle),
  ];
}
