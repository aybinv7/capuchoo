import type { Lanes } from "@capuchoo/replay";

export type ActivityKind = "step" | "error" | "warning" | "request" | "route";

export interface ActivityItem {
  id: string;
  /** Milliseconds into the session. */
  at: number;
  kind: ActivityKind;
  title: string;
  detail: string | null;
}

const LIMIT = 400;

function requestFailed(status: number | null, error: string | null): boolean {
  return error !== null || (status !== null && status >= 400);
}

/**
 * What happened in a session, in order, for a phone: what the person did, where they went, what
 * broke. Logs and successful requests are left to the dashboard's inspector - on a small screen
 * they bury the few lines that explain a report.
 */
export function buildActivity(lanes: Lanes, origin: number): ActivityItem[] {
  const items: ActivityItem[] = [];
  for (const step of lanes.steps)
    items.push({ id: step.id, at: step.t - origin, kind: "step", title: step.label, detail: null });
  for (const marker of lanes.markers)
    if (marker.kind === "route")
      items.push({
        id: marker.id,
        at: marker.t - origin,
        kind: "route",
        title: marker.label,
        detail: null,
      });
  for (const entry of lanes.console)
    if (entry.level === "error" || entry.level === "warn")
      items.push({
        id: entry.id,
        at: entry.t - origin,
        kind: entry.level === "error" ? "error" : "warning",
        title: entry.text.split("\n", 1)[0] ?? "",
        detail: entry.site,
      });
  for (const entry of lanes.network)
    if (requestFailed(entry.status, entry.error))
      items.push({
        id: entry.id,
        at: entry.t - origin,
        kind: "request",
        title: `${entry.method} ${entry.url}`,
        detail: entry.error ?? (entry.status === null ? null : String(entry.status)),
      });
  items.sort((a, b) => a.at - b.at);
  return items.length > LIMIT ? items.slice(items.length - LIMIT) : items;
}

/** The activity list, rebuilt as lanes fill, and the item the playhead has reached. */
export function useSessionActivity(lanes: Ref<Lanes>, origin: Ref<number>, time: Ref<number>) {
  const items = computed(() => buildActivity(lanes.value, origin.value));
  const current = computed(() => {
    const list = items.value;
    let low = 0;
    let high = list.length - 1;
    let found = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (list[mid]!.at <= time.value) {
        found = mid;
        low = mid + 1;
      } else high = mid - 1;
    }
    return found;
  });
  return { items, current };
}
