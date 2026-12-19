import type { ComputedRef } from "vue";
import type {
  ConsoleLaneEntry,
  DatabaseLaneEntry,
  Lanes,
  MarkerLaneEntry,
  NetworkLaneEntry,
  StepLaneEntry,
} from "@capuchoo/replay";

/** The lane entry an item was read from, kept whole so its detail sheet has everything. */
export type ActivitySource =
  | { kind: "step"; entry: StepLaneEntry }
  | { kind: "route"; entry: MarkerLaneEntry }
  | { kind: "error" | "warning" | "log"; entry: ConsoleLaneEntry }
  | { kind: "request" | "call"; entry: NetworkLaneEntry }
  | { kind: "change"; entry: DatabaseLaneEntry };

export type ActivityKind = ActivitySource["kind"];

export type ActivityItem = ActivitySource & {
  id: string;
  /** Milliseconds into the session. */
  at: number;
  title: string;
  detail: string | null;
};

/** The views of one session the replay offers beside the video. */
export type Lens = "story" | "console" | "network" | "data";
export const LENSES: readonly Lens[] = ["story", "console", "network", "data"];

const STORY_LIMIT = 400;

export function requestFailed(status: number | null, error: string | null): boolean {
  return error !== null || (status !== null && status >= 400);
}

const byTime = (a: ActivityItem, b: ActivityItem) => a.at - b.at;

function consoleItem(entry: ConsoleLaneEntry, origin: number): ActivityItem {
  return {
    id: entry.id,
    at: entry.t - origin,
    kind: entry.level === "error" ? "error" : entry.level === "warn" ? "warning" : "log",
    entry,
    title: entry.text.split("\n", 1)[0] ?? "",
    detail: entry.site,
  };
}

function networkItem(entry: NetworkLaneEntry, origin: number): ActivityItem {
  const failed = requestFailed(entry.status, entry.error);
  return {
    id: entry.id,
    at: entry.t - origin,
    kind: failed ? "request" : "call",
    entry,
    title: `${entry.method} ${entry.url}`,
    detail:
      entry.error ??
      (entry.status === null ? null : `${entry.status} · ${Math.round(entry.duration)} ms`),
  };
}

function changeTitle(entry: DatabaseLaneEntry): string {
  const table = entry.table ?? entry.changes[0]?.table ?? entry.db;
  if (entry.kind === "change") return `${entry.type ?? "change"} ${table}`;
  const tables = new Set(entry.changes.map((change) => change.table));
  return tables.size > 1
    ? `${entry.changes.length} × ${[...tables].join(", ")}`
    : `${entry.changes.length} × ${table}`;
}

function changeItem(entry: DatabaseLaneEntry, origin: number): ActivityItem {
  return {
    id: entry.id,
    at: entry.t - origin,
    kind: "change",
    entry,
    title: changeTitle(entry),
    detail: entry.error ?? entry.db,
  };
}

/** Every console line, error or not, in order. */
export function buildConsole(lanes: Lanes, origin: number): ActivityItem[] {
  return lanes.console.map((entry) => consoleItem(entry, origin)).sort(byTime);
}

/** Every request, the failed ones marked as such. */
export function buildNetwork(lanes: Lanes, origin: number): ActivityItem[] {
  return lanes.network.map((entry) => networkItem(entry, origin)).sort(byTime);
}

/** Every write the app's databases reported. */
export function buildData(lanes: Lanes, origin: number): ActivityItem[] {
  return lanes.database.map((entry) => changeItem(entry, origin)).sort(byTime);
}

/**
 * The story of a session, in order: what the person did, where they went, what broke. Plain logs
 * and successful requests have lenses of their own - mixed in here they bury the few lines that
 * explain a report.
 */
export function buildActivity(lanes: Lanes, origin: number): ActivityItem[] {
  const items: ActivityItem[] = [];
  for (const step of lanes.steps)
    items.push({
      id: step.id,
      at: step.t - origin,
      kind: "step",
      entry: step,
      title: step.label,
      detail: null,
    });
  for (const marker of lanes.markers)
    if (marker.kind === "route")
      items.push({
        id: marker.id,
        at: marker.t - origin,
        kind: "route",
        entry: marker,
        title: marker.label,
        detail: null,
      });
  for (const entry of lanes.console)
    if (entry.level === "error" || entry.level === "warn") items.push(consoleItem(entry, origin));
  for (const entry of lanes.network)
    if (requestFailed(entry.status, entry.error)) items.push(networkItem(entry, origin));
  items.sort(byTime);
  return items.length > STORY_LIMIT ? items.slice(items.length - STORY_LIMIT) : items;
}

/** The last item at or before `time`, or -1: a binary search, since lenses run to thousands. */
export function indexAt(list: readonly ActivityItem[], time: number): number {
  let low = 0;
  let high = list.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (list[mid]!.at <= time) {
      found = mid;
      low = mid + 1;
    } else high = mid - 1;
  }
  return found;
}

const BUILDERS: Record<Lens, (lanes: Lanes, origin: number) => ActivityItem[]> = {
  story: buildActivity,
  console: buildConsole,
  network: buildNetwork,
  data: buildData,
};

/**
 * One lens's items and the one the playhead has reached. Only the lens on screen is built: the
 * others are computed when first read, so a session with thousands of logs costs nothing until the
 * console is opened.
 */
export function useSessionLenses(lanes: Ref<Lanes>, origin: Ref<number>, time: Ref<number>) {
  const lens = ref<Lens>("story");
  const built = Object.fromEntries(
    LENSES.map((name) => [name, computed(() => BUILDERS[name](lanes.value, origin.value))]),
  ) as Record<Lens, ComputedRef<ActivityItem[]>>;
  const items = computed(() => built[lens.value].value);
  const current = computed(() => indexAt(items.value, time.value));
  const counts = computed(() => ({
    console: lanes.value.console.length,
    network: lanes.value.network.length,
    data: lanes.value.database.length,
  }));
  return { lens, items, current, counts, story: built.story };
}
