import { request, type Credentials } from "./http";

const query = (version: string, path?: string) => {
  const params = new URLSearchParams({ version });
  if (path) params.set("path", path);
  return params.toString();
};

/** The source maps uploaded for one version of an app, which put a recorded stack back in source. */
export const sourceMapsApi = {
  list: (credentials: Credentials, appId: string, version: string) =>
    request<{ maps?: Array<{ path?: unknown }> }>(
      credentials,
      "GET",
      `/api/apps/${encodeURIComponent(appId)}/source-maps?${query(version)}`,
    ),

  file: (credentials: Credentials, appId: string, version: string, path: string) =>
    request<unknown>(
      credentials,
      "GET",
      `/api/apps/${encodeURIComponent(appId)}/source-maps/file?${query(version, path)}`,
    ),
};
