import type { PageLanguage } from "./language";

const LOCALES: Record<PageLanguage, string> = { en: "en-GB", fr: "fr-FR", ar: "ar-DZ" };
const MEGABYTE = 1024 * 1024;

/** `48.2 MB`, counted the way Android's own download screen counts. */
export function pageSize(bytes: number, language: PageLanguage): string {
  const value = bytes / MEGABYTE;
  return new Intl.NumberFormat(LOCALES[language], {
    style: "unit",
    unit: "megabyte",
    maximumFractionDigits: value >= 100 ? 0 : 1,
  }).format(value);
}

export function pageDate(value: Date | string, language: PageLanguage): string {
  return new Intl.DateTimeFormat(LOCALES[language], { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(value),
  );
}

const ANDROID_RELEASES: Readonly<Record<number, string>> = {
  21: "5.0",
  22: "5.1",
  23: "6.0",
  24: "7.0",
  25: "7.1",
  26: "8.0",
  27: "8.1",
  28: "9",
  29: "10",
  30: "11",
  31: "12",
  32: "12L",
  33: "13",
  34: "14",
  35: "15",
  36: "16",
};

/** The Android version people know, for an SDK level; null for a level this table does not name. */
export function androidRelease(minSdk: number | null): string | null {
  return minSdk === null ? null : (ANDROID_RELEASES[minSdk] ?? null);
}
