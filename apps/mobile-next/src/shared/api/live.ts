import { request, type Credentials } from "./http";
import type { ServerRecordingRule, WatchTicket } from "./types";

const device = (deviceUuid: string) => `/api/devices/${encodeURIComponent(deviceUuid)}`;

/**
 * Watching a live device and assisting one. Both hand back a ticket for a WebSocket - which no
 * CORS rule applies to - so after these calls the phone talks to the server directly.
 */
export const liveApi = {
  watch: (credentials: Credentials, deviceUuid: string) =>
    request<WatchTicket>(credentials, "POST", `${device(deviceUuid)}/watch`),

  startAssist: <T>(credentials: Credentials, deviceUuid: string) =>
    request<T>(credentials, "POST", `${device(deviceUuid)}/assist`),

  endAssist: (credentials: Credentials, sessionId: string) =>
    request<null>(credentials, "DELETE", `/api/assist/${encodeURIComponent(sessionId)}`),

  rules: (credentials: Credentials, appId: string) =>
    request<{ rules: ServerRecordingRule[] }>(
      credentials,
      "GET",
      `/api/apps/${appId}/recording-rules`,
    ),

  /** Puts a device live for some minutes, or ends it with `null`. Developers only. */
  setLive: (credentials: Credentials, appId: string, deviceUuid: string, minutes: number | null) =>
    request<unknown>(credentials, "PUT", `/api/apps/${appId}/recording-rules`, {
      scope: "device",
      device_id: deviceUuid,
      live_minutes: minutes,
    }),
};
