import { useMutation } from "@tanstack/vue-query";
import {
  parseBuildDetail,
  toBuild,
  toBuildDetail,
  type BuildDetailDocument,
} from "@/domains/builds/builds.mappers";
import { findBuild, saveBuild } from "@/domains/builds/builds.repository";
import { runParts } from "@/domains/builds/runParts";
import { useAccess } from "@/shared/access/useAccess";
import { buildsApi } from "@/shared/api/builds";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { useServerFetch } from "@/shared/query/useServerFetch";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { isFinished } from "../components/runStatus";
import { createRunReader } from "../utils/runReader";

const LIVE_POLL_MS = 5_000;

type RunAction = { kind: "cancel" } | { kind: "rerun"; failedOnly: boolean };

/**
 * One run: its row, its CI jobs with their steps, its own reported steps and the deploys under it.
 * The detail is fetched on open and, while the run is unfinished and the page is in view, every
 * five seconds, some of those through the CI provider, so a pipeline can be watched step by step
 * to the end. Cancel and rerun are a developer's.
 * Reads `build`.
 */
export function useRunDetail(buildId: string) {
  const { app } = useWorkspace();
  const access = useAccess();
  const failure = useApiFailure();
  const snackbar = useSnackbar();
  const haptics = useHaptics();
  const { t } = useI18n();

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

  const run = computed(() => query.data.value ?? null);
  const live = computed(() => !!run.value && !isFinished(run.value.status));

  function context() {
    const current = app.value;
    const credentials = current ? credentialsOf(current.accountId) : null;
    return current && credentials ? { accountId: current.accountId, credentials } : null;
  }

  function credentials() {
    const scope = context();
    if (!scope) throw new Error(t("api.unauthorized"));
    return scope.credentials;
  }

  const read = createRunReader({
    detail: (signal) => buildsApi.detail({ ...credentials(), signal }, buildId),
    sync: (signal) => buildsApi.sync({ ...credentials(), signal }, buildId),
  });

  const fetch = useServerFetch({
    key: () => (app.value ? ["runs:detail", app.value.accountId, buildId] : null),
    run: async (signal) => {
      const scope = context();
      if (!scope) return;
      const detail = await read(run.value, signal);
      await saveBuild(rdb, toBuildDetail(scope.accountId, detail));
    },
    pollEvery: () => (live.value ? LIVE_POLL_MS : false),
  });

  const action = useMutation({
    mutationFn: async (request: RunAction) => {
      const scope = context();
      if (!scope) throw new Error(t("api.unauthorized"));
      const response =
        request.kind === "cancel"
          ? await buildsApi.cancel(scope.credentials, buildId)
          : await buildsApi.rerun(scope.credentials, buildId, request.failedOnly);
      if (response.build && response.build.id !== buildId)
        await saveBuild(rdb, toBuild(scope.accountId, response.build));
    },
    onSuccess: (_, request) => {
      haptics.confirm();
      void snackbar.show({
        message: t(request.kind === "cancel" ? "runs.cancelled" : "runs.rerunStarted"),
      });
      void fetch.refresh();
    },
    onError: (cause) => {
      void snackbar.show({ message: failure.describe(cause) });
    },
  });

  /** A run that moved loses its stored jobs until they are fetched again; the last ones stay up. */
  const document = computed<BuildDetailDocument | null>(
    (shown) => parseBuildDetail(run.value?.detail ?? null) ?? shown ?? null,
  );
  const parts = computed(() =>
    run.value && document.value ? runParts(run.value, document.value) : null,
  );

  watch(
    () => run.value?.status,
    (status, before) => {
      if (before && status !== before) void fetch.refresh();
    },
  );

  function act(request: RunAction): void {
    if (!action.isPending.value) action.mutate(request);
  }

  return {
    run,
    parts,
    loaded: computed(() => query.data.value !== undefined),
    live,
    loading: fetch.loading,
    error: fetch.error,
    busy: computed(() => (action.isPending.value ? (action.variables.value?.kind ?? null) : null)),
    canAct: computed(() => access.allows("developer") && run.value?.kind === "pipeline"),
    refresh: fetch.refresh,
    cancel: () => act({ kind: "cancel" }),
    rerun: (failedOnly: boolean) => act({ kind: "rerun", failedOnly }),
  };
}
