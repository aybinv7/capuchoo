import { toDevice } from "@/domains/fleet/fleet.mappers";
import { listDevices, saveDevices } from "@/domains/fleet/fleet.repository";
import { fleetApi } from "@/shared/api/fleet";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { UNREFINED, type DeviceRefineState } from "../types";
import { isRefined, toDeviceFilter } from "../utils/deviceRefine";
import { useFleetFetch } from "./useFleetFetch";

const PAGE = 200;

/**
 * The app's devices, most recently seen first. `refine` narrows both what the server is asked and
 * the rows read back, so a filter finds devices past the 200 most recent a fetch keeps; the search
 * runs over the rows on the phone. `total` is the server's count under the same filter, so the
 * screen can say when there are more than it holds. Reads `device`.
 */
export function useDeviceList(initial: DeviceRefineState = UNREFINED) {
  const { app } = useWorkspace();
  const term = ref("");
  const refine = ref<DeviceRefineState>({ ...initial });

  watch(
    () => app.value?.id,
    () => {
      refine.value = { ...UNREFINED };
    },
  );

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return [];
      return listDevices(
        getDatabase().db,
        current.accountId,
        current.id,
        term.value,
        toDeviceFilter(refine.value, Date.now()),
      );
    },
    {
      tables: ["device"],
      queryKey: () => [
        "devices:list",
        app.value?.accountId,
        app.value?.id,
        term.value,
        refine.value.activeDays,
        refine.value.channelId,
        refine.value.version,
      ],
      debounce: 120,
    },
  );

  const fetch = useFleetFetch(
    () => ["list", refine.value.activeDays, refine.value.channelId, refine.value.version],
    async ({ accountId, appId, credentials }) => {
      const asked = { ...refine.value };
      const page = await fleetApi.devices(credentials, appId, { ...asked, limit: PAGE });
      const rows = page.devices ?? [];
      await saveDevices(
        rdb,
        accountId,
        appId,
        rows.map((row) => toDevice(accountId, row)),
        {
          filter: toDeviceFilter(asked, Date.now()),
          complete: page.total <= rows.length,
        },
      );
      return page.total;
    },
  );

  return {
    term,
    refine,
    refined: computed(() => isRefined(refine.value)),
    clearRefine() {
      refine.value = { ...UNREFINED };
    },
    total: computed(() => fetch.data.value ?? null),
    devices: computed(() => query.data.value ?? []),
    loaded: computed(() => query.data.value !== null && query.data.value !== undefined),
    loading: fetch.loading,
    error: fetch.error,
    refresh: fetch.refresh,
  };
}
