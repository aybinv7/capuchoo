import type { ShareTarget } from "@capuchoo/core";
import { request, type Credentials } from "./http";
import type { ServerEnvironment } from "./types";

/** One active link of `GET /api/apps/:id/share-links`. */
export interface ServerShareLink {
  id: string;
  /** Null when this account may see the link but could not have made it. */
  url: string | null;
  target: ShareTarget;
  channel_id: string | null;
  channel_name: string | null;
  native_id: string | null;
  version_name: string | null;
  version_code: number | null;
  environment: ServerEnvironment | null;
  created_at: string;
  created_by: string | null;
  expires_at: string;
  downloads: number;
  last_download_at: string | null;
}

export interface ShareLinkRequest {
  target: ShareTarget;
  /** The channel's or the build's id. */
  id: string;
  expires_in_days: number;
}

/** Links that let anyone download an Android build, made and turned off by a developer. */
export const shareLinksApi = {
  list: (credentials: Credentials, appId: string) =>
    request<{ links: ServerShareLink[] }>(credentials, "GET", `/api/apps/${appId}/share-links`),

  create: (credentials: Credentials, appId: string, body: ShareLinkRequest) =>
    request<ServerShareLink>(credentials, "POST", `/api/apps/${appId}/share-links`, body),

  turnOff: (credentials: Credentials, appId: string, linkId: string) =>
    request<void>(credentials, "DELETE", `/api/apps/${appId}/share-links/${linkId}`),
};
