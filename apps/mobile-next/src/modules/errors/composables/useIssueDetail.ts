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
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/**
 * One error and the sessions it happened in. The sessions are fetched when the page opens - they
 * are only ever needed here - and kept, so a second visit and an offline one show them at once.
 * Reads `issue` and `issue_session`.
 */
export function useIssueDetail(issueId: string) {
  const { app } = useWorkspace();
  const access = useAccess();
  const snackbar = useSnackbar();
  const haptics = useHaptics();
  const failure = useApiFailure();
  const { t } = useI18n();
  const loadingSessions = ref(false);
  const sessionsError = ref<string | null>(null);
  const busy = ref(false);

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
      tables: ["issue", "issue_session"],
      queryKey: () => ["errors:detail", app.value?.accountId, issueId],
      debounce: 50,
    },
  );

  async function loadSessions(): Promise<void> {
    const current = app.value;
    const credentials = current ? credentialsOf(current.accountId) : null;
    if (!current || !credentials) return;
    loadingSessions.value = true;
    sessionsError.value = null;
    try {
      const response = await insightsApi.issueSessions(credentials, issueId);
      await saveIssueSessions(
        rdb,
        current.accountId,
        issueId,
        toIssueSessions(current.accountId, current.id, issueId, response.sessions ?? []),
      );
    } catch (error) {
      sessionsError.value = failure.describe(error);
    } finally {
      loadingSessions.value = false;
    }
  }

  const issue = computed(() => query.data.value?.issue ?? null);
  const canResolve = computed(() => access.allows("developer"));

  async function toggleResolved(): Promise<void> {
    const current = app.value;
    const row = issue.value;
    const credentials = current ? credentialsOf(current.accountId) : null;
    if (!current || !row || !credentials || busy.value) return;
    const next = row.status === "resolved" ? "open" : "resolved";
    busy.value = true;
    try {
      await insightsApi.setIssueStatus(credentials, issueId, next);
      await setIssueStatus(rdb, current.accountId, issueId, next, new Date().toISOString());
      haptics.confirm();
      void snackbar.show({
        message: t(next === "resolved" ? "errors.resolved" : "errors.reopened"),
      });
    } catch (error) {
      void snackbar.show({ message: failure.describe(error) });
    } finally {
      busy.value = false;
    }
  }

  onMounted(loadSessions);

  return {
    issue,
    sessions: computed(() => query.data.value?.sessions ?? []),
    loaded: computed(() => query.data.value !== null),
    loadingSessions,
    sessionsError,
    canResolve,
    busy,
    toggleResolved,
    reload: loadSessions,
  };
}
