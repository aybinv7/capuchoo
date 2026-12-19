import { toIssues, toRecordings, toRecordingStats } from "@/domains/insights/insights.mappers";
import { saveInsights } from "@/domains/insights/insights.repository";
import { ApiError } from "@/shared/api/errors";
import { insightsApi } from "@/shared/api/insights";
import { rdb } from "@/shared/database";
import { credentialsOf } from "@/shared/session/useSession";
import { insightSync } from "@/shared/sync/insightSync";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const SESSIONS = 100;
const REPORTS = 50;

/**
 * Installs the insight sync - recording stats, every grouped error, the latest sessions and the
 * latest reports, fetched in parallel and written in one transaction - and drives it for the app
 * in context.
 */
export function useInsightSyncHandler(): void {
  const workspace = useWorkspace();

  insightSync.provide(async ([accountId, appId], signal) => {
    const found = credentialsOf(accountId);
    if (!found) throw new ApiError("signed out", 401);
    const credentials = { ...found, signal };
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
  });

  insightSync.use(
    () => {
      const app = workspace.app.value;
      return app ? [app.accountId, app.id] : null;
    },
    { drive: true },
  );
}
