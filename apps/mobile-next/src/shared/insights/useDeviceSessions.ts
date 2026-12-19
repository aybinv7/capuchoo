import { toRecordings } from "@/domains/insights/insights.mappers";
import { listDeviceRecordings, upsertRecordings } from "@/domains/insights/insights.repository";
import { insightsApi } from "@/shared/api/insights";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { useServerFetch } from "@/shared/query/useServerFetch";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/**
 * One device's sessions: asked of the server by device, not picked out of the app's latest
 * hundred, so a phone that has not recorded lately still shows its last ones. Stored beside the
 * app's sessions and read back from SQLite. The device page shows three; its "all sessions"
 * page the rest. Reads `recording`.
 */
export function useDeviceSessions(deviceUuid: MaybeRefOrGetter<string | null>, limit?: number) {
  const { app } = useWorkspace();

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      const uuid = toValue(deviceUuid);
      if (!current || !uuid) return [];
      return listDeviceRecordings(getDatabase().db, current.accountId, current.id, uuid, limit);
    },
    {
      tables: ["recording"],
      queryKey: () => [
        "device:sessions",
        app.value?.accountId,
        app.value?.id,
        toValue(deviceUuid),
        limit,
      ],
      debounce: 50,
    },
  );

  const fetch = useServerFetch({
    key: () => {
      const current = app.value;
      const uuid = toValue(deviceUuid);
      return current && uuid ? ["device:sessions", current.accountId, current.id, uuid] : null;
    },
    run: async (signal) => {
      const current = app.value;
      const uuid = toValue(deviceUuid);
      const credentials = current ? credentialsOf(current.accountId) : null;
      if (!current || !uuid || !credentials) return;
      const page = await insightsApi.sessions({ ...credentials, signal }, current.id, {
        deviceId: uuid,
        limit: 100,
      });
      await upsertRecordings(rdb, toRecordings(current.accountId, current.id, [page.sessions]));
    },
  });

  return {
    sessions: computed(() => query.data.value ?? []),
    loaded: computed(() => query.data.value !== null),
    loading: fetch.loading,
    error: fetch.error,
    refresh: fetch.refresh,
  };
}
