import type { DeviceSummary } from "@/shared/api/fleet.types";
import { toDevice, toDeviceEvents } from "@/domains/fleet/fleet.mappers";
import { findDevice, listDeviceEvents, saveDeviceDetail } from "@/domains/fleet/fleet.repository";
import { fleetApi } from "@/shared/api/fleet";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { describeOwner } from "@/shared/utils/device/deviceOwner";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { useFleetFetch } from "./useFleetFetch";

function parseJson<T>(json: string | null | undefined): T | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

/**
 * One device: what it runs, where it gets updates, its last month in numbers and its latest
 * update events. Detail and events are fetched together when the page opens and written in one
 * transaction. Reads `device` and `device_event`.
 */
export function useDeviceDetail(deviceId: string) {
  const { app } = useWorkspace();

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return null;
      const db = getDatabase().db;
      const [device, events] = await Promise.all([
        findDevice(db, current.accountId, deviceId),
        listDeviceEvents(db, current.accountId, deviceId),
      ]);
      return { device: device ?? null, events };
    },
    {
      tables: ["device", "device_event"],
      queryKey: () => ["devices:detail", app.value?.accountId, deviceId],
      debounce: 50,
    },
  );

  const fetch = useFleetFetch(["detail", deviceId], async ({ accountId, appId, credentials }) => {
    const [detail, events] = await Promise.all([
      fleetApi.device(credentials, deviceId),
      fleetApi.deviceEvents(credentials, deviceId),
    ]);
    await saveDeviceDetail(
      rdb,
      toDevice(accountId, detail),
      toDeviceEvents(accountId, appId, deviceId, events.events ?? []),
    );
  });

  const device = computed(() => query.data.value?.device ?? null);
  const described = computed(() => describeOwner(device.value?.attributes));

  return {
    device,
    events: computed(() => query.data.value?.events ?? []),
    summary: computed(() => parseJson<DeviceSummary>(device.value?.summary)),
    /** Who is on the phone, and everything else its app attached to it. */
    owner: computed(() => described.value.owner),
    attributes: computed(() => described.value.rest),
    loaded: computed(() => query.data.value !== null && query.data.value !== undefined),
    loading: fetch.loading,
    error: fetch.error,
    refresh: fetch.refresh,
  };
}
