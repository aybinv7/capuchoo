import type { ServerApp } from "./types";
import { request, upload, type Credentials } from "./http";

/**
 * An app's icon. The phone sends `source=dashboard`: like the dashboard, it is a person choosing
 * the icon, which a later deploy must never overwrite. Needs the app's admin role.
 */
export const appIconApi = {
  upload: (
    credentials: Credentials,
    appId: string,
    bytes: Uint8Array<ArrayBuffer>,
    contentType: string,
  ) =>
    upload<ServerApp & { changed: boolean }>(
      credentials,
      "PUT",
      `/api/apps/${appId}/icon?source=dashboard`,
      bytes,
      contentType,
    ),
  remove: (credentials: Credentials, appId: string) =>
    request<null>(credentials, "DELETE", `/api/apps/${appId}/icon`),
};
