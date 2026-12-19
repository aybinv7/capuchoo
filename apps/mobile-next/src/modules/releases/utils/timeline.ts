export interface Dated {
  createdAt: string;
}

export interface DayGroup<T extends Dated> {
  /** `YYYY-MM-DD` in local time - stable across re-renders, so it can key a list. */
  key: string;
  items: T[];
}

/**
 * Native builds and OTA bundles as one history, newest first. They are one story - an APK, then
 * the bundles that patch it - and two lists made the newest bundle sit below every APK ever built.
 * Equal timestamps keep their incoming order, so the result is stable.
 */
export function newestFirst<T extends Dated>(items: readonly T[]): T[] {
  return items
    .map((item, index) => ({ item, index, at: Date.parse(item.createdAt) }))
    .sort((a, b) => (b.at || 0) - (a.at || 0) || a.index - b.index)
    .map(({ item }) => item);
}

function localDay(at: Date): string {
  const month = String(at.getMonth() + 1).padStart(2, "0");
  const day = String(at.getDate()).padStart(2, "0");
  return `${at.getFullYear()}-${month}-${day}`;
}

/** Consecutive runs of one local day. Expects items already in display order. */
export function groupByDay<T extends Dated>(items: readonly T[]): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const item of items) {
    const at = new Date(item.createdAt);
    const key = Number.isNaN(at.getTime()) ? "unknown" : localDay(at);
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, items: [item] });
  }
  return groups;
}

/**
 * "Today", "Yesterday", then a short weekday and date - and the year only once it is not this one,
 * since a release history mostly lives in the last few weeks.
 */
export function dayHeading(key: string, now: Date, locale: string): string {
  if (key === "unknown") return "—";
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(year!, month! - 1, day!);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  if (days === 0 || days === -1) {
    const text = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
    return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  }
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  }).format(date);
}
