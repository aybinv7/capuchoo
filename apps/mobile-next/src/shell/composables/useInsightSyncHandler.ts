import { useDocumentVisibility } from "@vueuse/core";
import { toIssues, toRecordings, toRecordingStats } from "@/domains/insights/insights.mappers";
import { saveInsights } from "@/domains/insights/insights.repository";
import { ApiError } from "@/shared/api/http";
import { insightsApi } from "@/shared/api/insights";
import { rdb } from "@/shared/database";
import { credentialsOf } from "@/shared/session/useSession";
import { appSyncKey } from "@/shared/sync/appSync";
import { provideInsightSync, syncInsights } from "@/shared/sync/insightSync";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const STALE_AFTER_MS = 60_000;
const SESSIONS = 100;
const REPORTS = 50;

function splitKey(key: string): [string, string] {
  const at = key.lastIndexOf("|");
  return [key.slice(0, at), key.slice(at + 1)];
}

/**
 * Installs the insight sync - recording stats, every grouped error, the latest sessions and the
 * latest reports, fetched in parallel and written in one transaction - and runs it for the app in
 * context, and again when the phone comes back after a minute away.
 */
export function useInsightSyncHandler(): void {
  const workspace = useWorkspace();
  const lastSynced = new Map<string, number>();

  provideInsightSync(async (key) => {
    const [accountId, appId] = splitKey(key);
    const credentials = credentialsOf(accountId);
    if (!credentials) throw new ApiError("signed out", 401);
    const [stats, issues, latest, reports] = await Promise.all([
      insightsApi.stats(credentials, appId),
      insightsApi.issues(credentials, appId),
      insightsApi.sessions(credentials, appId, { limit: SESSIONS }),
      insightsApi.sessions(credentials, appId, { limit: REPORTS, reports: true }),
    ]);
    const at = new Date().toISOString();
    await saveInsights(rdb, accountId, appId, {
      stats: toRecordingStats(accountId, appId, stats, at),
      issues: toIssues(accountId, appId, issues.issues ?? []),
      recordings: toRecordings(accountId, appId, [latest.sessions ?? [], reports.sessions ?? []]),
    });
    lastSynced.set(key, Date.now());
  });

  function run(): void {
    const app = workspace.app.value;
    if (!app) return;
    syncInsights(appSyncKey(app.accountId, app.id)).catch((error: unknown) => {
      console.warn("[sync] insight sync failed", app.id, error);
    });
  }

  watch(() => workspace.app.value?.id, run, { immediate: true });

  watch(useDocumentVisibility(), (state) => {
    const app = workspace.app.value;
    if (state !== "visible" || !app) return;
    if (Date.now() - (lastSynced.get(appSyncKey(app.accountId, app.id)) ?? 0) > STALE_AFTER_MS)
      run();
  });
}
