import { request, type Credentials } from "./http";
import type { NotificationPreferences, ServerNotification } from "./types";

/** `/api/me`: this phone's push registration, the inbox and push preferences, per server. */
export const meApi = {
  registerPush: (credentials: Credentials, token: string, label: string | null) =>
    request<null>(credentials, "POST", "/api/me/push-tokens", {
      token,
      platform: "android",
      label,
    }),

  unregisterPush: (credentials: Credentials, token: string) =>
    request<null>(credentials, "DELETE", "/api/me/push-tokens", { token }),

  notifications: (credentials: Credentials, limit = 100) =>
    request<ServerNotification[]>(credentials, "GET", `/api/me/notifications?limit=${limit}`),

  markRead: (credentials: Credentials, ids: readonly string[] | "all") =>
    request<{ updated: number }>(
      credentials,
      "POST",
      "/api/me/notifications/read",
      ids === "all" ? { all: true } : { ids },
    ),

  preferences: (credentials: Credentials) =>
    request<NotificationPreferences>(credentials, "GET", "/api/me/notification-preferences"),

  setPreference: (credentials: Credentials, kind: string, push: boolean) =>
    request<{ kind: string; push: boolean }>(
      credentials,
      "PUT",
      `/api/me/notification-preferences/${encodeURIComponent(kind)}`,
      { push },
    ),
};
