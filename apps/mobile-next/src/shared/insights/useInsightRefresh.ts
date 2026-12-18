import { appSyncKey } from "@/shared/sync/appSync";
import { insightSyncState, syncInsights } from "@/shared/sync/insightSync";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/** Pull-to-refresh for anything recording saw in the app in context, and whether it is running. */
export function useInsightRefresh() {
  const { app } = useWorkspace();

  const syncing = computed(() => {
    const current = app.value;
    return (
      !!current &&
      insightSyncState.value.running &&
      insightSyncState.value.key === appSyncKey(current.accountId, current.id)
    );
  });

  function refresh(): Promise<void> {
    const current = app.value;
    return current ? syncInsights(appSyncKey(current.accountId, current.id)) : Promise.resolve();
  }

  return { syncing, refresh };
}
