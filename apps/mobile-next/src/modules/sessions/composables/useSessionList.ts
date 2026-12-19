import {
  listRecordings,
  recordingFacets,
  type RecordingFacets,
  type RecordingFilter,
} from "@/domains/insights/insights.repository";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import { sessionFilter } from "@/shared/insights/sessionFilter";
import { useInsightRefresh } from "@/shared/insights/useInsightRefresh";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import type { SessionRefineState } from "../components/SessionRefine.vue";

const NO_FACETS: RecordingFacets = { devices: [], versions: [], channels: [] };

/**
 * The app in context's latest sessions: a kind (all, with errors, reports) and, narrowing it, one
 * device, build or channel. Another section may ask for a kind (`sessionFilter.request`); the
 * newest ask wins. The choices come from what is stored, with counts. Reads `recording` for the
 * list, `recording` and `device` for the choices.
 */
export function useSessionList() {
  const { app } = useWorkspace();
  const insights = useInsightRefresh();
  const filter = ref<RecordingFilter>(sessionFilter.requested.value?.filter ?? "all");
  const refine = ref<SessionRefineState>({ deviceUuid: null, version: null, channel: null });

  watch(
    () => sessionFilter.requested.value?.at,
    () => {
      const ask = sessionFilter.requested.value;
      if (ask) filter.value = ask.filter;
    },
  );
  watch(
    () => app.value?.id,
    () => {
      refine.value = { deviceUuid: null, version: null, channel: null };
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
      tables: ["recording"],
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

  return {
    app,
    filter,
    refine,
    refined: computed(() => Object.values(refine.value).some(Boolean)),
    facets: computed(() => facets.data.value ?? NO_FACETS),
    sessions: computed(() => query.data.value ?? []),
    loaded: computed(() => query.data.value !== null),
    syncing: insights.syncing,
    refresh: insights.refresh,
    clearRefine() {
      refine.value = { deviceUuid: null, version: null, channel: null };
    },
  };
}
