import { insightSync } from "@/shared/sync/insightSync";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/** Pull-to-refresh for anything recording saw in the app in context, and whether it is running. */
export function useInsightRefresh() {
  const { app } = useWorkspace();
  const sync = insightSync.use(() => {
    const current = app.value;
    return current ? [current.accountId, current.id] : null;
  });
  return { syncing: sync.syncing, refresh: sync.refresh };
}
