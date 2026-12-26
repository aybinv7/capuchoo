import { toRecordings } from "@/domains/insights/insights.mappers";
import {
  listRecordings,
  recordingFacets,
  upsertRecordings,
  type RecordingFacets,
  type RecordingFilter,
} from "@/domains/insights/insights.repository";
import { insightsApi } from "@/shared/api/insights";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { sessionFilter } from "@/shared/insights/sessionFilter";
import { useInsightRefresh } from "@/shared/insights/useInsightRefresh";
import { useServerFetch } from "@/shared/query/useServerFetch";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import type { SessionRefineState } from "../components/SessionRefine.vue";

const NO_FACETS: RecordingFacets = { devices: [], versions: [], channels: [] };
const NARROWED = 100;

const unrefined = (version: string | null = null): SessionRefineState => ({
  deviceUuid: null,
  version,
  channel: null,
});

/**
 * The app in context's latest sessions: a kind (all, with errors, reports) and, narrowing it, one
 * device, build or channel. Another section may ask for a kind and a version
 * (`sessionFilter.request`); the newest ask wins. One device or build is also asked of the server,
 * since the latest sessions the sync keeps may hold none of its own; a sync replaces those rows, so
 * they are asked again after it. The choices come from what is stored, with counts. Reads
 * `recording` and `device`.
 */
export function useSessionList() {
  const { app } = useWorkspace();
  const insights = useInsightRefresh();
  const filter = ref<RecordingFilter>(sessionFilter.requested.value?.filter ?? "all");
  const refine = ref<SessionRefineState>(unrefined(sessionFilter.requested.value?.version));

  watch(
    () => sessionFilter.requested.value?.at,
    () => {
      const ask = sessionFilter.requested.value;
      if (!ask) return;
      filter.value = ask.filter;
      refine.value = unrefined(ask.version);
    },
  );
  watch(
    () => app.value?.id,
    () => {
      refine.value = unrefined();
    },
  );

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      return current
        ? listRecordings(
            getDatabase().db,
            current.accountId,
            current.id,
            filter.value,
            refine.value,
          )
        : [];
    },
    {
      tables: ["recording", "device"],
      queryKey: () => [
        "sessions:list",
        app.value?.accountId,
        app.value?.id,
        filter.value,
        refine.value.deviceUuid,
        refine.value.version,
        refine.value.channel,
      ],
      debounce: 50,
    },
  );

  const facets = useReactiveQuery(
    async () => {
      const current = app.value;
      return current ? recordingFacets(getDatabase().db, current.accountId, current.id) : NO_FACETS;
    },
    {
      tables: ["recording", "device"],
      queryKey: () => ["sessions:facets", app.value?.accountId, app.value?.id],
      debounce: 150,
    },
  );

  const narrowed = useServerFetch({
    key: () => {
      const current = app.value;
      const { deviceUuid, version } = refine.value;
      return current && (deviceUuid || version)
        ? ["sessions:narrowed", current.accountId, current.id, filter.value, deviceUuid, version]
        : null;
    },
    run: async (signal) => {
      const current = app.value;
      const credentials = current ? credentialsOf(current.accountId) : null;
      if (!current || !credentials) return;
      const page = await insightsApi.sessions({ ...credentials, signal }, current.id, {
        limit: NARROWED,
        errors: filter.value === "errors",
        reports: filter.value === "reports",
        deviceId: refine.value.deviceUuid,
        version: refine.value.version,
      });
      await upsertRecordings(
        rdb,
        toRecordings(current.accountId, current.id, [page.sessions ?? []]),
      );
    },
  });
  watch(insights.syncing, (syncing) => {
    if (!syncing) void narrowed.refresh();
  });

  return {
    app,
    filter,
    refine,
    refined: computed(() => Object.values(refine.value).some(Boolean)),
    facets: computed(() => facets.data.value ?? NO_FACETS),
    sessions: computed(() => query.data.value ?? []),
    loaded: computed(() => query.data.value !== null),
    syncing: computed(() => insights.syncing.value || narrowed.loading.value),
    refresh: insights.refresh,
    clearRefine() {
      refine.value = unrefined();
    },
  };
}
