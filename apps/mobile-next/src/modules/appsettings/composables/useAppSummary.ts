import { findApp } from "@/domains/accounts/accounts.repository";
import { endpointHost } from "@/shared/api/endpoint";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/** The app in context as the server described it, and which server it lives on. Reads `app`. */
export function useAppSummary() {
  const { app } = useWorkspace();

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return null;
      return findApp(getDatabase().db, current.accountId, current.id);
    },
    {
      tables: ["app"],
      queryKey: () => ["app-settings:summary", app.value?.accountId, app.value?.id],
      debounce: 50,
    },
  );

  const host = computed(() => {
    const current = app.value;
    const endpoint = current ? credentialsOf(current.accountId)?.endpoint : null;
    return endpoint ? endpointHost(endpoint) : null;
  });

  return { app, row: computed(() => query.data.value ?? null), host };
}
