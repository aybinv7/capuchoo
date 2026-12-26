import { request, type Credentials } from "./http";
import type { ServerBuild, ServerBuildDetail } from "./builds.types";

/** CI runs and CLI deploys of an app, and what a developer may do to a run. */
export const buildsApi = {
  list: (credentials: Credentials, appId: string, limit = 50) =>
    request<ServerBuild[]>(
      credentials,
      "GET",
      `/api/apps/${appId}/builds?scope=top&limit=${limit}`,
    ),

  detail: (credentials: Credentials, buildId: string) =>
    request<ServerBuildDetail>(credentials, "GET", `/api/builds/${buildId}`),

  /** Has the server read the run back from its CI provider, then answers with it. */
  sync: (credentials: Credentials, buildId: string) =>
    request<ServerBuildDetail>(credentials, "POST", `/api/builds/${buildId}/sync`, {}),

  cancel: (credentials: Credentials, buildId: string) =>
    request<{ build: ServerBuild | null }>(
      credentials,
      "POST",
      `/api/builds/${buildId}/cancel`,
      {},
    ),

  rerun: (credentials: Credentials, buildId: string, failedOnly: boolean) =>
    request<{ build: ServerBuild | null }>(credentials, "POST", `/api/builds/${buildId}/rerun`, {
      failed_only: failedOnly,
    }),
};
