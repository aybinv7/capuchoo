import { toRecordings } from "@/domains/insights/insights.mappers";
import { listDeviceRecordings, upsertRecordings } from "@/domains/insights/insights.repository";
import { insightsApi } from "@/shared/api/insights";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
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
  const failure = useApiFailure();
  const loading = ref(false);
  const error = ref<string | null>(null);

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

  async function refresh(): Promise<void> {
    const current = app.value;
    const uuid = toValue(deviceUuid);
    const credentials = current ? credentialsOf(current.accountId) : null;
    if (!current || !uuid || !credentials || loading.value) return;
    loading.value = true;
    try {
      const page = await insightsApi.sessions(credentials, current.id, {
        deviceId: uuid,
        limit: 100,
      });
      await upsertRecordings(rdb, toRecordings(current.accountId, current.id, [page.sessions]));
      error.value = null;
    } catch (cause) {
      error.value = failure.describe(cause);
    } finally {
      loading.value = false;
    }
  }

  watch(
    () => [app.value?.id, toValue(deviceUuid)],
    () => void refresh(),
    { immediate: true },
  );

  return {
    sessions: computed(() => query.data.value ?? []),
    loaded: computed(() => query.data.value !== null),
    loading,
    error,
    refresh,
  };
}
