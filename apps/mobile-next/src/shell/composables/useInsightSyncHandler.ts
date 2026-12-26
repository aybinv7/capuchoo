import { toDevice } from "@/domains/fleet/fleet.mappers";
import { saveDevices } from "@/domains/fleet/fleet.repository";
import { toIssues, toRecordings, toRecordingStats } from "@/domains/insights/insights.mappers";
import { saveInsights } from "@/domains/insights/insights.repository";
import { ApiError } from "@/shared/api/errors";
import { fleetApi } from "@/shared/api/fleet";
import type { Credentials } from "@/shared/api/http";
import { insightsApi } from "@/shared/api/insights";
import { rdb } from "@/shared/database";
import { credentialsOf } from "@/shared/session/useSession";
import { insightSync } from "@/shared/sync/insightSync";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const SESSIONS = 100;
const WITH_ERRORS = 50;
const REPORTS = 50;
const DEVICES = 200;

/**
 * Servers from before sessions carried `attributes` still say who is on a phone in its device row,
 * so those rows are kept for the lists to read it from. Sessions are already stored by then: a
 * failure here costs the names, not the sync.
 */
async function keepOwners(
  credentials: Credentials,
  accountId: string,
  appId: string,
): Promise<void> {
  try {
    const page = await fleetApi.devices(credentials, appId, { limit: DEVICES });
    const rows = page.devices ?? [];
    await saveDevices(
      rdb,
      accountId,
      appId,
      rows.map((row) => toDevice(accountId, row)),
      { complete: page.total <= rows.length },
    );
  } catch (error) {
    if (!credentials.signal?.aborted) console.warn("[insights] could not read who is on", error);
  }
}

/**
 * Installs the insight sync - recording stats, every grouped error, the latest sessions, the latest
 * ones with errors and the latest reports, fetched in parallel and written in one transaction - and
 * drives it for the app in context.
 */
export function useInsightSyncHandler(): void {
  const workspace = useWorkspace();

  insightSync.provide(async ([accountId, appId], signal) => {
    const found = credentialsOf(accountId);
    if (!found) throw new ApiError("signed out", 401);
    const credentials = { ...found, signal };
    const [stats, issues, latest, failing, reports] = await Promise.all([
      insightsApi.stats(credentials, appId),
      insightsApi.issues(credentials, appId),
      insightsApi.sessions(credentials, appId, { limit: SESSIONS }),
      insightsApi.sessions(credentials, appId, { limit: WITH_ERRORS, errors: true }),
      insightsApi.sessions(credentials, appId, { limit: REPORTS, reports: true }),
    ]);
    const at = new Date().toISOString();
    const pages = [latest.sessions ?? [], failing.sessions ?? [], reports.sessions ?? []];
    await saveInsights(rdb, accountId, appId, {
      stats: toRecordingStats(accountId, appId, stats, at),
      issues: toIssues(accountId, appId, issues.issues ?? []),
      recordings: toRecordings(accountId, appId, pages),
    });
    if (pages.flat().some((session) => session.attributes === undefined))
      await keepOwners(credentials, accountId, appId);
  });

  insightSync.use(
    () => {
      const app = workspace.app.value;
      return app ? [app.accountId, app.id] : null;
    },
    { drive: true },
  );
}
