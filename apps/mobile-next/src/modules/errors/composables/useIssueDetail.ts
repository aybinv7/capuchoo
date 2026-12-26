import { useMutation } from "@tanstack/vue-query";
import { toIssueSessions } from "@/domains/insights/insights.mappers";
import {
  findIssue,
  listIssueSessions,
  saveIssueSessions,
  setIssueStatus,
} from "@/domains/insights/insights.repository";
import { useAccess } from "@/shared/access/useAccess";
import { insightsApi } from "@/shared/api/insights";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { useServerFetch } from "@/shared/query/useServerFetch";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/**
 * One error and the sessions it happened in. The sessions are fetched when the page opens - they
 * are only ever needed here - and kept, so a second visit and an offline one show them at once.
 * Reads `issue`, `issue_session` and `device`.
 */
export function useIssueDetail(issueId: string) {
  const { app } = useWorkspace();
  const access = useAccess();
  const snackbar = useSnackbar();
  const haptics = useHaptics();
  const failure = useApiFailure();
  const { t } = useI18n();

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current) return null;
      const db = getDatabase().db;
      const [issue, sessions] = await Promise.all([
        findIssue(db, current.accountId, issueId),
        listIssueSessions(db, current.accountId, issueId),
      ]);
      return { issue, sessions };
    },
    {
      tables: ["issue", "issue_session", "device"],
      queryKey: () => ["errors:detail", app.value?.accountId, issueId],
      debounce: 50,
    },
  );

  const sessions = useServerFetch({
    key: () => (app.value ? ["errors:sessions", app.value.accountId, issueId] : null),
    run: async (signal) => {
      const current = app.value;
      const credentials = current ? credentialsOf(current.accountId) : null;
      if (!current || !credentials) return;
      const response = await insightsApi.issueSessions({ ...credentials, signal }, issueId);
      await saveIssueSessions(
        rdb,
        current.accountId,
        issueId,
        toIssueSessions(current.accountId, current.id, issueId, response.sessions ?? []),
      );
    },
  });

  const issue = computed(() => query.data.value?.issue ?? null);
  const canResolve = computed(() => access.allows("developer"));

  const status = useMutation({
    mutationFn: async (next: "open" | "resolved") => {
      const current = app.value;
      const credentials = current ? credentialsOf(current.accountId) : null;
      if (!current || !credentials) throw new Error(t("api.unauthorized"));
      await insightsApi.setIssueStatus(credentials, issueId, next);
      await setIssueStatus(rdb, current.accountId, issueId, next, new Date().toISOString());
    },
    onSuccess: (_, next) => {
      haptics.confirm();
      void snackbar.show({
        message: t(next === "resolved" ? "errors.resolved" : "errors.reopened"),
      });
    },
    onError: (error) => {
      void snackbar.show({ message: failure.describe(error) });
    },
  });

  function toggleResolved(): void {
    const row = issue.value;
    if (!row || status.isPending.value) return;
    status.mutate(row.status === "resolved" ? "open" : "resolved");
  }

  return {
    issue,
    sessions: computed(() => query.data.value?.sessions ?? []),
    loaded: computed(() => query.data.value !== null),
    loadingSessions: sessions.loading,
    sessionsError: sessions.error,
    canResolve,
    busy: status.isPending,
    toggleResolved,
    reload: sessions.refresh,
  };
}
