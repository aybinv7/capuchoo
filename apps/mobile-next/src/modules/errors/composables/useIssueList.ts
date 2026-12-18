import { listIssues, type IssueFilter } from "@/domains/insights/insights.repository";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import { useInsightRefresh } from "@/shared/insights/useInsightRefresh";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/** The app in context's errors, unresolved (open and regressed) or resolved. Reads `issue`. */
export function useIssueList() {
  const { app } = useWorkspace();
  const insights = useInsightRefresh();
  const filter = ref<IssueFilter>("unresolved");

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      return current
        ? listIssues(getDatabase().db, current.accountId, current.id, filter.value)
        : [];
    },
    {
      tables: ["issue"],
      queryKey: () => ["errors:list", app.value?.accountId, app.value?.id, filter.value],
      debounce: 50,
    },
  );

  return {
    app,
    filter,
    issues: computed(() => query.data.value ?? []),
    loaded: computed(() => query.data.value !== null),
    syncing: insights.syncing,
    refresh: insights.refresh,
  };
}
