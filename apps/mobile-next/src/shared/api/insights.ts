import { request, type Credentials } from "./http";
import type {
  RecordingDetailResponse,
  RecordingStatsResponse,
  ServerIssue,
  ServerIssueSession,
  ServerRecording,
} from "./types";

/** What recording saw in an app: stats, grouped errors, sessions and problem reports. */
export const insightsApi = {
  stats: (credentials: Credentials, appId: string, days = 30) =>
    request<RecordingStatsResponse>(
      credentials,
      "GET",
      `/api/apps/${appId}/recording-stats?days=${days}`,
    ),

  issues: (credentials: Credentials, appId: string, limit = 200) =>
    request<{ issues: ServerIssue[] }>(
      credentials,
      "GET",
      `/api/apps/${appId}/recording-issues?status=all&limit=${limit}`,
    ),

  issueSessions: (credentials: Credentials, issueId: string) =>
    request<{ sessions: ServerIssueSession[] }>(
      credentials,
      "GET",
      `/api/recording-issues/${issueId}`,
    ),

  setIssueStatus: (credentials: Credentials, issueId: string, status: "open" | "resolved") =>
    request<{ id: string; status: string }>(
      credentials,
      "PATCH",
      `/api/recording-issues/${issueId}`,
      { status },
    ),

  sessions: (
    credentials: Credentials,
    appId: string,
    options: { limit?: number; reports?: boolean } = {},
  ) =>
    request<{ sessions: ServerRecording[]; next_cursor: string | null }>(
      credentials,
      "GET",
      `/api/apps/${appId}/recordings?limit=${options.limit ?? 100}${options.reports ? "&reports=true" : ""}`,
    ),

  recording: (credentials: Credentials, recordingId: string) =>
    request<RecordingDetailResponse>(credentials, "GET", `/api/recordings/${recordingId}`),

  segmentPath: (recordingId: string, seq: number) =>
    `/api/recordings/${recordingId}/segments/${seq}`,

  assetPath: (assetId: string) => `/api/recording-assets/${assetId}`,
};
