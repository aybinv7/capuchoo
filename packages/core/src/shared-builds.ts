/**
 * One build for every channel. By default a channel only serves builds of its own flavour: the
 * staging build may talk to another server, carry other keys or be another app altogether, and
 * nothing in the file says it does not. An app whose flavours are the same program can say so, and
 * a build tested on `dev` then reaches `prod` by moving a pointer.
 *
 * Such an app counts its native builds once over all flavours, from a number above every build it
 * had when it said so. What was counted per flavour before that number proves nothing in another
 * flavour: build 40 of dev and build 40 of prod are two different files.
 */

import type { NativeGate } from "./native-gate.js";

export interface PromotedArtefact {
  kind: "ota" | "native";
  versionCode?: number | null | undefined;
  minNativeVersion?: NativeGate;
  signingCert?: string | null | undefined;
}

export interface PromotionFacts {
  artefact: PromotedArtefact;
  /** How messages name the artefact: "Bundle 1.4.0". */
  label: string;
  channelName: string;
  /** Certificate of the native build the channel serves now; null when unknown or none. */
  currentSigningCert?: string | null | undefined;
  /** The app's first shared build number. */
  sharedFrom: number;
  rollback?: boolean | undefined;
  /** Whether the channel itself has ever served this artefact. */
  servedHere?: boolean | undefined;
}

export type PromotionRefusal = "before-shared-numbers" | "signed-differently" | "never-served-here";

export type PromotionVerdict =
  | { ok: true }
  | { ok: false; reason: PromotionRefusal; message: string };

/** What must hold, beyond the ordinary rules, before a channel serves another flavour's build. */
export function checkPromotion(facts: PromotionFacts): PromotionVerdict {
  const { artefact, label, channelName, sharedFrom } = facts;

  if (facts.rollback && !facts.servedHere) {
    return {
      ok: false,
      reason: "never-served-here",
      message: `"${channelName}" has never served ${label}. A rollback goes back to a release the channel already served.`,
    };
  }

  if (artefact.kind === "native") {
    if ((artefact.versionCode ?? 0) < sharedFrom) {
      return {
        ok: false,
        reason: "before-shared-numbers",
        message: `${label} is build ${artefact.versionCode ?? 0}, and the numbers this app's channels share start at ${sharedFrom}. Publish a new build to move it between channels.`,
      };
    }
    if (facts.currentSigningCert && artefact.signingCert !== facts.currentSigningCert) {
      return {
        ok: false,
        reason: "signed-differently",
        message: artefact.signingCert
          ? `${label} is signed with another certificate than the build "${channelName}" serves. Android refuses to install it over that one.`
          : `${label} does not say which certificate signed it, so nothing proves that phones on "${channelName}" can install it. Publish it again with a current CLI.`,
      };
    }
    return { ok: true };
  }

  const gate = Number(artefact.minNativeVersion ?? 0);
  if (gate > 0 && gate < sharedFrom) {
    return {
      ok: false,
      reason: "before-shared-numbers",
      message: `${label} needs native build ${gate}, and the numbers this app's channels share start at ${sharedFrom}: below that, each flavour has its own build ${gate}. Publish it again with --min-native ${sharedFrom} or higher, or without one if every installed build can run it.`,
    };
  }
  return { ok: true };
}

/** A native build as numbering reads it. */
export interface NumberedBuild {
  platform: string;
  flavour: string | null;
  version_code: number;
  /** Counted over all flavours together. */
  shared_code?: boolean | undefined;
}

/**
 * The native build number after every one a phone on this flavour's channels could hold: those of
 * its flavour, those counted for all flavours, and never below the app's first shared number.
 */
export function nextBuildNumber(
  builds: readonly NumberedBuild[],
  target: { platform: string; flavour: string; sharedFrom?: number | null | undefined },
): number {
  const highest = builds
    .filter(
      (build) =>
        build.platform === target.platform &&
        (build.flavour === target.flavour || build.shared_code === true),
    )
    .reduce((max, build) => Math.max(max, build.version_code), 0);
  return Math.max(highest + 1, target.sharedFrom ?? 1);
}
