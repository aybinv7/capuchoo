import type {
  RecordingStatsResponse,
  ServerIssue,
  ServerIssueSession,
  ServerRecording,
} from "@/shared/api/types";
import type {
  IssueSessionTable,
  IssueStatus,
  IssueTable,
  RecordingStatsTable,
  RecordingTable,
} from "@/shared/database/schema";
import { recordedDeviceLabel } from "@/shared/utils/device/recordedDevice";

export interface Insights {
  stats: RecordingStatsTable;
  issues: IssueTable[];
  recordings: RecordingTable[];
}

const ISSUE_STATUSES = new Set<IssueStatus>(["open", "resolved", "regressed"]);

function count(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : 0;
}

export function toRecordingStats(
  accountId: string,
  appId: string,
  stats: RecordingStatsResponse,
  at: string,
): RecordingStatsTable {
  return {
    account_id: accountId,
    app_id: appId,
    days: count(stats.days),
    sessions: count(stats.totals?.sessions),
    error_sessions: count(stats.totals?.error_sessions),
    reports: count(stats.totals?.reports),
    devices: count(stats.totals?.devices),
    live_now: count(stats.totals?.live_now),
    error_rate: typeof stats.totals?.error_rate === "number" ? stats.totals.error_rate : null,
    avg_duration_ms:
      typeof stats.totals?.avg_duration_ms === "number" ? stats.totals.avg_duration_ms : null,
    issues_open: count(stats.issues?.open),
    issues_regressed: count(stats.issues?.regressed),
    issues_new: count(stats.issues?.new),
    recorders_total: count(stats.recorders?.total),
    recorders_online: count(stats.recorders?.online),
    daily: JSON.stringify(
      (stats.daily ?? []).map((row) => ({
        day: row.day,
        sessions: count(row.sessions),
        error_sessions: count(row.error_sessions),
      })),
    ),
    versions: JSON.stringify(
      (stats.versions ?? []).map((row) => ({
        version: row.version,
        sessions: count(row.sessions),
        error_sessions: count(row.error_sessions),
        devices: count(row.devices),
      })),
    ),
    synced_at: at,
  };
}

export function toIssues(
  accountId: string,
  appId: string,
  rows: readonly ServerIssue[],
): IssueTable[] {
  return rows.map((row) => ({
    account_id: accountId,
    id: row.id,
    app_id: appId,
    message: row.message || "",
    frame: row.frame ?? null,
    status: ISSUE_STATUSES.has(row.status) ? row.status : "open",
    occurrences: count(row.occurrences),
    sessions: count(row.sessions),
    devices: count(row.devices),
    first_version: row.first_version ?? null,
    last_version: row.last_version ?? null,
    first_seen: row.first_seen,
    last_seen: row.last_seen,
    resolved_at: row.resolved_at ?? null,
  }));
}

const attributesOf = (row: { attributes?: Record<string, unknown> | null }) =>
  row.attributes === undefined ? null : JSON.stringify(row.attributes ?? {});

/** Sessions from several pages - the latest, and the latest reports - once each. */
export function toRecordings(
  accountId: string,
  appId: string,
  pages: readonly (readonly ServerRecording[])[],
): RecordingTable[] {
  const seen = new Map<string, RecordingTable>();
  for (const page of pages)
    for (const row of page) {
      if (seen.has(row.id)) continue;
      seen.set(row.id, {
        account_id: accountId,
        id: row.id,
        app_id: appId,
        device_uuid: row.device_uuid ?? "",
        device_id: row.device_id,
        platform: row.platform,
        version_name: row.version_name ?? null,
        version_code: row.version_code ?? null,
        channel: row.channel ?? null,
        start: row.start,
        note: row.note?.trim() ? row.note : null,
        device: JSON.stringify({ ...row.device, model_name: row.model_name ?? null }),
        attributes: attributesOf(row),
        started_at: new Date(row.started_at).toISOString(),
        ended_at: new Date(row.ended_at).toISOString(),
        duration_ms: count(row.duration_ms),
        segment_count: count(row.segment_count),
        size_bytes: count(row.size_bytes),
        error_count: count(row.error_count),
        finished: row.finished ? 1 : 0,
        live: row.live ? 1 : 0,
      });
    }
  return [...seen.values()];
}

export function toIssueSessions(
  accountId: string,
  appId: string,
  issueId: string,
  rows: readonly ServerIssueSession[],
): IssueSessionTable[] {
  return rows.map((row) => ({
    account_id: accountId,
    app_id: appId,
    issue_id: issueId,
    session_id: row.id,
    device_id: row.device_id,
    device_label: recordedDeviceLabel(
      { ...row.device, model_name: row.model_name },
      row.device_id.slice(0, 8),
    ),
    attributes: attributesOf(row),
    version_name: row.version_name ?? null,
    note: row.note ?? null,
    started_at: new Date(row.started_at).toISOString(),
    offset_ms: count(row.offset_ms),
    occurrences: count(row.occurrences),
  }));
}
