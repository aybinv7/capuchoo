import { listBuilds } from "@/domains/builds/builds.repository";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/** The app's latest CI runs and CLI deploys, newest first, as the app sync kept them. Reads `build`. */
export function useRunList() {
  const { app } = useWorkspace();
  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return [];
      return listBuilds(getDatabase().db, current.accountId, current.id);
    },
    {
      tables: ["build"],
      queryKey: () => ["runs:list", app.value?.accountId, app.value?.id],
      debounce: 50,
    },
  );

  return {
    runs: computed(() => query.data.value ?? []),
    loaded: computed(() => query.data.value !== null && query.data.value !== undefined),
  };
}
