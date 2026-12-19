import { parseBuildDetail, toBuild, toBuildDetail } from "@/domains/builds/builds.mappers";
import { findBuild, saveBuild } from "@/domains/builds/builds.repository";
import { useAccess } from "@/shared/access/useAccess";
import { buildsApi } from "@/shared/api/builds";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { isFinished } from "../components/runStatus";

const LIVE_POLL_MS = 5_000;

/**
 * One run: its row, its CI jobs with their steps, its own reported steps and the deploys under it.
 * The detail is fetched on open and, while the run is unfinished and the page is in view, every
 * five seconds, so a pipeline can be watched to the end. Cancel and rerun are a developer's.
 * Reads `build`.
 */
export function useRunDetail(buildId: string) {
  const { app } = useWorkspace();
  const access = useAccess();
  const failure = useApiFailure();
  const snackbar = useSnackbar();
  const haptics = useHaptics();
  const { t } = useI18n();
  const loading = ref(false);
  const error = ref<string | null>(null);
  const busy = ref<"cancel" | "rerun" | null>(null);
  const visibility = useDocumentVisibility();
  let inFlight: Promise<void> | null = null;

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return null;
      return (await findBuild(getDatabase().db, current.accountId, buildId)) ?? null;
    },
    {
      tables: ["build"],
      queryKey: () => ["runs:detail", app.value?.accountId, buildId],
      debounce: 50,
    },
  );

  function context() {
    const current = app.value;
    const credentials = current ? credentialsOf(current.accountId) : null;
    return current && credentials ? { accountId: current.accountId, credentials } : null;
  }

  function refresh(): Promise<void> {
    if (inFlight) return inFlight;
    const scope = context();
    if (!scope) return Promise.resolve();
    loading.value = true;
    inFlight = buildsApi
      .detail(scope.credentials, buildId)
      .then((detail) => saveBuild(rdb, toBuildDetail(scope.accountId, detail)))
      .then(() => {
        error.value = null;
      })
      .catch((cause: unknown) => {
        error.value = failure.describe(cause);
      })
      .finally(() => {
        loading.value = false;
        inFlight = null;
      });
    return inFlight;
  }

  const run = computed(() => query.data.value ?? null);
  const live = computed(() => !!run.value && !isFinished(run.value.status));

  const poll = useIntervalFn(
    () => {
      if (visibility.value === "visible") void refresh();
    },
    LIVE_POLL_MS,
    { immediate: false },
  );
  watch(live, (on) => (on ? poll.resume() : poll.pause()), { immediate: true });

  async function act(kind: "cancel" | "rerun", failedOnly = false): Promise<void> {
    const scope = context();
    if (!scope || busy.value) return;
    busy.value = kind;
    try {
      const response =
        kind === "cancel"
          ? await buildsApi.cancel(scope.credentials, buildId)
          : await buildsApi.rerun(scope.credentials, buildId, failedOnly);
      haptics.confirm();
      void snackbar.show({
        message: t(kind === "cancel" ? "runs.cancelled" : "runs.rerunStarted"),
      });
      if (response.build && response.build.id !== buildId)
        await saveBuild(rdb, toBuild(scope.accountId, response.build));
      await refresh();
    } catch (cause) {
      void snackbar.show({ message: failure.describe(cause) });
    } finally {
      busy.value = null;
    }
  }

  onMounted(refresh);

  return {
    run,
    detail: computed(() => parseBuildDetail(run.value?.detail ?? null)),
    loaded: computed(() => query.data.value !== undefined),
    live,
    loading,
    error,
    busy,
    canAct: computed(() => access.allows("developer") && run.value?.kind === "pipeline"),
    refresh,
    cancel: () => act("cancel"),
    rerun: (failedOnly: boolean) => act("rerun", failedOnly),
  };
}
