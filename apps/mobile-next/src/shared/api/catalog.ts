import { request, type Credentials } from "./http";
import type {
  AppStatsResponse,
  ArtefactsResponse,
  ChannelHistoryRow,
  PointRequest,
  ServerChannel,
} from "./types";

/** An app's channels, builds and numbers, and what a developer may do to a channel. */
export const catalogApi = {
  artefacts: (credentials: Credentials, appId: string) =>
    request<ArtefactsResponse>(credentials, "GET", `/api/apps/${appId}/artefacts?limit=200`),

  stats: (credentials: Credentials, appId: string, days = 30) =>
    request<AppStatsResponse>(credentials, "GET", `/api/apps/${appId}/stats?days=${days}`),

  history: (credentials: Credentials, channelId: string, limit = 50) =>
    request<ChannelHistoryRow[]>(
      credentials,
      "GET",
      `/api/channels/${channelId}/history?limit=${limit}`,
    ),

  point: (credentials: Credentials, channelId: string, body: PointRequest) =>
    request<ServerChannel>(credentials, "POST", `/api/channels/${channelId}/point`, body),

  pause: (credentials: Credentials, channelId: string, reason?: string) =>
    request<ServerChannel>(
      credentials,
      "POST",
      `/api/channels/${channelId}/pause`,
      reason ? { reason } : {},
    ),

  /** A short-lived link to a native build's file; fetched right before each download attempt. */
  nativeDownload: (credentials: Credentials, nativeId: string) =>
    request<{ url: string; expires_in: number }>(
      credentials,
      "GET",
      `/api/natives/${nativeId}/download`,
    ),

  resume: (credentials: Credentials, channelId: string) =>
    request<ServerChannel>(credentials, "POST", `/api/channels/${channelId}/resume`, {}),
};
