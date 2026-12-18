import { listRecordings, type RecordingFilter } from "@/domains/insights/insights.repository";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import { sessionFilter } from "@/shared/insights/sessionFilter";
import { useInsightRefresh } from "@/shared/insights/useInsightRefresh";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/**
 * The app in context's latest sessions, filtered to those with errors or to problem reports.
 * Another section may ask for a filter (`sessionFilter.request`); the newest ask wins. Reads
 * `recording`.
 */
export function useSessionList() {
  const { app } = useWorkspace();
  const insights = useInsightRefresh();
  const filter = ref<RecordingFilter>(sessionFilter.requested.value?.filter ?? "all");

  watch(
    () => sessionFilter.requested.value?.at,
    () => {
      const ask = sessionFilter.requested.value;
      if (ask) filter.value = ask.filter;
    },
  );

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      return current
        ? listRecordings(getDatabase().db, current.accountId, current.id, filter.value)
        : [];
    },
    {
      tables: ["recording"],
      queryKey: () => ["sessions:list", app.value?.accountId, app.value?.id, filter.value],
      debounce: 50,
    },
  );

  return {
    app,
    filter,
    sessions: computed(() => query.data.value ?? []),
    loaded: computed(() => query.data.value !== null),
    syncing: insights.syncing,
    refresh: insights.refresh,
  };
}
