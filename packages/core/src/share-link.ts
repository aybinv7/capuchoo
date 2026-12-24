/**
 * What a share link may be, decided once for the server that makes it and the clients that ask for
 * one: a public address an Android build can be downloaded from without an account.
 */

export const SHARE_LINK_LIMITS = Object.freeze({
  minDays: 1,
  maxDays: 90,
  defaultDays: 7,
  /** Active links per app, so a list of them always shows every one. */
  activePerApp: 100,
});

/** `channel` follows whatever the channel serves when the link is opened; `build` never moves. */
export const SHARE_TARGETS = ["channel", "build"] as const;
export type ShareTarget = (typeof SHARE_TARGETS)[number];

/** Whether a link may last this long: whole days, within the limits. */
export function isShareDuration(days: unknown): days is number {
  return (
    typeof days === "number" &&
    Number.isInteger(days) &&
    days >= SHARE_LINK_LIMITS.minDays &&
    days <= SHARE_LINK_LIMITS.maxDays
  );
}

const NAME_LENGTH = 80;

function filePart(value: string): string {
  return value
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}._-]+/gu, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, NAME_LENGTH);
}

/**
 * The name an APK carries once it leaves Capuchoo - `Lemma-1.4.2.apk` - so the person who receives
 * it sees which app and version it is. Letters of any script are kept; anything a file system or a
 * header would refuse becomes a dash.
 */
export function apkFileName(appName: string, versionName: string): string {
  return `${[filePart(appName) || "app", filePart(versionName)].filter(Boolean).join("-")}.apk`;
}
