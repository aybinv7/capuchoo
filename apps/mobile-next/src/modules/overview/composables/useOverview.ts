import { findStats, listChannels } from "@/domains/catalog/catalog.repository";
import { findRecordingStats } from "@/domains/insights/insights.repository";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import { useInsightRefresh } from "@/shared/insights/useInsightRefresh";
import { parseRows } from "@/shared/insights/parseRows";
import { appSyncKey, syncApp } from "@/shared/sync/appSync";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { adoptionSlices, type VersionShareRow } from "../utils/adoption";

export interface DayCount {
  day: string;
  sessions: number;
  error_sessions: number;
}

export interface VersionCount {
  version: string;
  sessions: number;
  error_sessions: number;
  devices: number;
}

function isDay(row: unknown): row is DayCount {
  const value = row as DayCount;
  return typeof value?.day === "string" && typeof value.sessions === "number";
}

function isShare(row: unknown): row is VersionShareRow {
  const value = row as VersionShareRow;
  return typeof value?.version === "string" && typeof value.devices === "number";
}

function isVersion(row: unknown): row is VersionCount {
  const value = row as VersionCount;
  return typeof value?.version === "string" && typeof value.sessions === "number";
}

/**
 * How the app in context is doing, in one place: delivery (checks, installs, failures), the fleet
 * (which versions it runs, how far each channel has rolled out) and use (sessions, errors,
 * reports), each from its own sync. Reads `app_stats`, `channel` and `recording_stats`.
 */
export function useOverview() {
  const { app } = useWorkspace();
  const insights = useInsightRefresh();

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return null;
      const db = getDatabase().db;
      const [delivery, recording, channels] = await Promise.all([
        findStats(db, current.accountId, current.id),
        findRecordingStats(db, current.accountId, current.id),
        listChannels(db, current.accountId, current.id),
      ]);
      return { delivery, recording, channels };
    },
    {
      tables: ["app_stats", "recording_stats", "channel"],
      queryKey: () => ["overview:stats", app.value?.accountId, app.value?.id],
      debounce: 50,
    },
  );

  const delivery = computed(() => query.data.value?.delivery ?? null);
  const recording = computed(() => query.data.value?.recording ?? null);
  const days = computed(() => parseRows(recording.value?.daily, isDay));
  const versions = computed(() => parseRows(recording.value?.versions, isVersion));
  const adoption = computed(() => adoptionSlices(parseRows(delivery.value?.versions, isShare)));
  const channels = computed(() =>
    [...(query.data.value?.channels ?? [])].sort((a, b) => b.devices - a.devices),
  );

  async function refresh(): Promise<void> {
    const current = app.value;
    if (!current) return;
    await Promise.all([syncApp(appSyncKey(current.accountId, current.id)), insights.refresh()]);
  }

  return {
    app,
    delivery,
    recording,
    days,
    versions,
    adoption,
    channels,
    loaded: computed(() => query.data.value !== null),
    syncing: insights.syncing,
    refresh,
  };
}
