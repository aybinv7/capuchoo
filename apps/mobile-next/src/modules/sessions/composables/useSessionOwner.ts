import { findDevice } from "@/domains/fleet/fleet.repository";
import type { ServerRecording } from "@/shared/api/types";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import { describeOwner } from "@/shared/utils/device/deviceOwner";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/**
 * Who is on the phone a session was recorded on. The session says so itself on a server that knows;
 * on an older one it is read from the phone's row in the device list. It is who is on the phone
 * now: a phone handed over since then names its new holder. Reads `device`.
 */
export function useSessionOwner(session: MaybeRefOrGetter<ServerRecording | null>) {
  const { app } = useWorkspace();
  const deviceUuid = computed(() => {
    const current = toValue(session);
    return current && current.attributes === undefined ? current.device_uuid : null;
  });

  const device = useReactiveQuery(
    async () => {
      const current = app.value;
      const uuid = deviceUuid.value;
      if (!current || !uuid) return null;
      return (await findDevice(getDatabase().db, current.accountId, uuid)) ?? null;
    },
    {
      tables: ["device"],
      queryKey: () => ["sessions:owner", app.value?.accountId, deviceUuid.value],
      debounce: 50,
    },
  );

  const described = computed(() =>
    describeOwner(toValue(session)?.attributes ?? device.data.value?.attributes),
  );

  return {
    owner: computed(() => described.value.owner),
    attributes: computed(() => described.value.rest),
  };
}
