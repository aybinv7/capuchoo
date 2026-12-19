import { toDevice } from "@/domains/fleet/fleet.mappers";
import { listDevices, saveDevices } from "@/domains/fleet/fleet.repository";
import { fleetApi } from "@/shared/api/fleet";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { useFleetFetch } from "./useFleetFetch";

const PAGE = 200;

/**
 * The app's devices, most recently seen first, searched locally over what the last fetch kept:
 * the 200 most recent, which on a phone is the fleet anyone scrolls. `total` is the server's
 * count, so the screen can say when there are more than it holds. Reads `device`.
 */
export function useDeviceList() {
  const { app } = useWorkspace();
  const term = ref("");

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return [];
      return listDevices(getDatabase().db, current.accountId, current.id, term.value);
    },
    {
      tables: ["device"],
      queryKey: () => ["devices:list", app.value?.accountId, app.value?.id, term.value],
      debounce: 120,
    },
  );

  const fetch = useFleetFetch(["list"], async ({ accountId, appId, credentials }) => {
    const page = await fleetApi.devices(credentials, appId, PAGE);
    await saveDevices(
      rdb,
      accountId,
      appId,
      (page.devices ?? []).map((row) => toDevice(accountId, row)),
    );
    return page.total;
  });

  return {
    term,
    total: computed(() => fetch.data.value ?? null),
    devices: computed(() => query.data.value ?? []),
    loaded: computed(() => query.data.value !== null && query.data.value !== undefined),
    loading: fetch.loading,
    error: fetch.error,
    refresh: fetch.refresh,
  };
}
