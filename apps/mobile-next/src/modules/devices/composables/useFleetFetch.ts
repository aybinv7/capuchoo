import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import type { Credentials } from "@/shared/api/http";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

interface FleetContext {
  accountId: string;
  appId: string;
  credentials: Credentials;
}

/**
 * A fetch the page runs when it opens and on pull-to-refresh, written to SQLite by `run`. What
 * the screen shows always comes from the reactive query; this only says whether a fetch is under
 * way and why the last one failed, so an offline visit shows the rows it kept and says so.
 */
export function useFleetFetch(run: (context: FleetContext) => Promise<void>) {
  const { app } = useWorkspace();
  const failure = useApiFailure();
  const loading = ref(false);
  const error = ref<string | null>(null);
  let inFlight: Promise<void> | null = null;

  function refresh(): Promise<void> {
    if (inFlight) return inFlight;
    const current = app.value;
    const credentials = current ? credentialsOf(current.accountId) : null;
    if (!current || !credentials) return Promise.resolve();
    loading.value = true;
    error.value = null;
    inFlight = run({ accountId: current.accountId, appId: current.id, credentials })
      .catch((cause: unknown) => {
        error.value = failure.describe(cause);
      })
      .finally(() => {
        loading.value = false;
        inFlight = null;
      });
    return inFlight;
  }

  onMounted(refresh);
  watch(
    () => app.value?.id,
    (next, before) => {
      if (next && next !== before) void refresh();
    },
  );

  return { loading, error, refresh };
}
