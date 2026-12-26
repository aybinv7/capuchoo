import { compareVersions, type ResolvedUpdate } from "@capuchoo/core";

export interface SelfUpdateOffer {
  /** A web bundle is applied by a restart; a native version is an APK Android installs. */
  kind: "bundle" | "native";
  version: string;
  required: boolean;
  notes: string | null;
  /** The file of a native version; null for a web bundle. */
  apk: { code: number; bytes: number; sha256: string | null } | null;
}

const SHA256 = /^[0-9a-f]{64}$/i;

/**
 * What the updater holds, as something to put in front of a person, or null when it is nothing to
 * them. The server offers any build above the installed one, but a phone already runs newer web
 * code than an optional build carries when bundles were applied since: installing that build would
 * first take the app back. A required one is always shown, because later bundles wait for it.
 */
export function offerOf(update: ResolvedUpdate | null, running: string): SelfUpdateOffer | null {
  if (!update) return null;
  const base = {
    version: update.version,
    required: update.required,
    notes: update.releaseNotes?.trim() || null,
  };
  if (update.kind !== "native") return { ...base, kind: "bundle", apk: null };
  if (!update.required && compareVersions(update.version, running) <= 0) return null;
  return {
    ...base,
    kind: "native",
    apk: {
      code: update.versionCode ?? 0,
      bytes: update.fileSize ?? 0,
      sha256: update.checksum && SHA256.test(update.checksum) ? update.checksum : null,
    },
  };
}
