import type { ChannelClass } from "./channel-class.js";

/**
 * Why a bundle's `--min-native` would keep it from ever leaving its channel. In an app that shares
 * its builds, a number below the first shared one names a different build on each flavour, so the
 * server refuses to promote the bundle. Said before anything is built.
 */
export function describeMinNativeProblems(facts: {
  kind: "ota" | "native";
  channel: ChannelClass;
  minNative: number | undefined;
  sharedFrom: number | null;
}): string[] {
  const { kind, channel, minNative, sharedFrom } = facts;
  if (kind !== "ota" || !minNative || sharedFrom === null || channel.environment === "prod")
    return [];
  if (minNative >= sharedFrom) return [];
  return [
    `--min-native ${minNative} is below ${sharedFrom}, where the build numbers this app's channels share start, ` +
      `so this bundle could never be promoted from "${channel.name}". Name build ${sharedFrom} or higher, or leave it out if every installed build can run the bundle.`,
  ];
}
