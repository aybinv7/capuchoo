import type { Credentials } from "@/shared/api/http";
import { useServerFetch } from "@/shared/query/useServerFetch";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

interface FleetContext {
  accountId: string;
  appId: string;
  credentials: Credentials;
}

/**
 * A devices screen's fetch into SQLite, for the app in context, identified by `scope` - the
 * screen and whatever else it fetches by. What the screen shows always comes from its reactive
 * query; this says whether a fetch is under way and why the last one failed.
 */
export function useFleetFetch<T = void>(
  scope: MaybeRefOrGetter<readonly unknown[]>,
  run: (context: FleetContext) => Promise<T>,
) {
  const { app } = useWorkspace();

  return useServerFetch<T | undefined>({
    key: () =>
      app.value ? ["devices", ...toValue(scope), app.value.accountId, app.value.id] : null,
    run: async (signal) => {
      const current = app.value;
      const found = current ? credentialsOf(current.accountId) : null;
      if (!current || !found) return undefined;
      return run({
        accountId: current.accountId,
        appId: current.id,
        credentials: { ...found, signal },
      });
    },
  });
}
