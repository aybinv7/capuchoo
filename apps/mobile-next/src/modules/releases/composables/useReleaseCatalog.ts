import {
  listBundles,
  listChannels,
  listNatives,
  type Bundle,
  type Channel,
  type NativeBuild,
} from "@/domains/catalog/catalog.repository";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import { appSyncKey, appSyncState, syncApp } from "@/shared/sync/appSync";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

export interface ReleaseCatalog {
  channels: Channel[];
  natives: NativeBuild[];
  bundles: Bundle[];
}

const EMPTY: ReleaseCatalog = { channels: [], natives: [], bundles: [] };

/**
 * The app in context's channels and builds, read together so a build's "served by" and the
 * channel list never disagree on screen. Reads `channel`, `native_build` and `bundle`.
 */
export function useReleaseCatalog() {
  const { app } = useWorkspace();

  const query = useReactiveQuery(
    async (): Promise<ReleaseCatalog> => {
      const current = app.value;
      if (!current) return EMPTY;
      const db = getDatabase().db;
      const [channels, natives, bundles] = await Promise.all([
        listChannels(db, current.accountId, current.id),
        listNatives(db, current.accountId, current.id),
        listBundles(db, current.accountId, current.id),
      ]);
      return { channels, natives, bundles };
    },
    {
      tables: ["channel", "native_build", "bundle"],
      queryKey: () => ["releases:catalog", app.value?.accountId, app.value?.id],
      debounce: 50,
    },
  );

  const syncing = computed(() => {
    const current = app.value;
    return (
      !!current &&
      appSyncState.value.running &&
      appSyncState.value.key === appSyncKey(current.accountId, current.id)
    );
  });

  function refresh(): Promise<void> {
    const current = app.value;
    return current ? syncApp(appSyncKey(current.accountId, current.id)) : Promise.resolve();
  }

  return {
    app,
    catalog: computed(() => query.data.value ?? EMPTY),
    loaded: computed(() => query.data.value !== null),
    syncing,
    refresh,
  };
}
