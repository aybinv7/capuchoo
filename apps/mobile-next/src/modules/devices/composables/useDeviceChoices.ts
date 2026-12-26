import { findStats, listChannels } from "@/domains/catalog/catalog.repository";
import { byImportance } from "@/domains/catalog/channelOrder";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import { parseRows } from "@/shared/insights/parseRows";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

interface VersionShare {
  version: string;
  devices: number;
}

function isShare(row: unknown): row is VersionShare {
  const value = row as VersionShare;
  return typeof value?.version === "string" && typeof value.devices === "number";
}

/**
 * What the devices list can be narrowed to, with how many devices of the whole fleet each choice
 * keeps: the versions the fleet runs, platforms summed, and the app's channels. Reads `app_stats`
 * and `channel`.
 */
export function useDeviceChoices() {
  const { app } = useWorkspace();

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return null;
      const db = getDatabase().db;
      const [stats, channels] = await Promise.all([
        findStats(db, current.accountId, current.id),
        listChannels(db, current.accountId, current.id),
      ]);
      return { stats, channels };
    },
    {
      tables: ["app_stats", "channel"],
      queryKey: () => ["devices:choices", app.value?.accountId, app.value?.id],
      debounce: 150,
    },
  );

  const versions = computed(() => {
    const devices = new Map<string, number>();
    for (const row of parseRows(query.data.value?.stats?.versions, isShare))
      devices.set(row.version, (devices.get(row.version) ?? 0) + row.devices);
    return [...devices].map(([version, count]) => ({ version, count }));
  });

  return {
    versions,
    channels: computed(() =>
      [...(query.data.value?.channels ?? [])]
        .sort(byImportance)
        .map(({ id, name, devices }) => ({ id, name, count: devices })),
    ),
  };
}
