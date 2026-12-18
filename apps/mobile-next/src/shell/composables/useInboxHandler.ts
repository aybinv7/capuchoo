import { useDocumentVisibility } from "@vueuse/core";
import { countUnread, saveInbox, toInboxRows } from "@/domains/inbox/inbox.repository";
import { meApi } from "@/shared/api/me";
import { ApiError } from "@/shared/api/http";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { inboxBadge } from "@/shared/inbox/inboxBadge";
import { credentialsOf, useSession } from "@/shared/session/useSession";
import { provideInboxSync, syncInbox } from "@/shared/sync/inboxSync";

const STALE_AFTER_MS = 30_000;

/**
 * Installs the inbox sync (the latest hundred notifications of an account, replacing its rows) and
 * keeps the bell's count for the account in context. Runs when the account changes and when the
 * phone comes back after half a minute; a push arriving runs it too, from the push handler.
 */
export function useInboxHandler(): void {
  const session = useSession();
  const lastSynced = new Map<string, number>();

  provideInboxSync(async (accountId) => {
    const credentials = credentialsOf(accountId);
    if (!credentials) throw new ApiError("signed out", 401);
    const rows = await meApi.notifications(credentials, 100);
    await saveInbox(rdb, accountId, toInboxRows(accountId, rows));
    lastSynced.set(accountId, Date.now());
  });

  function run(accountId: string | null): void {
    if (!accountId) return;
    syncInbox(accountId).catch((error: unknown) => {
      console.warn("[inbox] sync failed", error);
    });
  }

  watch(session.accountId, run, { immediate: true });
  watch(useDocumentVisibility(), (state) => {
    const accountId = session.accountId.value;
    if (
      state === "visible" &&
      accountId &&
      Date.now() - (lastSynced.get(accountId) ?? 0) > STALE_AFTER_MS
    )
      run(accountId);
  });

  const unread = useReactiveQuery(
    async () => {
      const accountId = session.accountId.value;
      return accountId ? countUnread(getDatabase().db, accountId) : 0;
    },
    { tables: ["notification"], queryKey: () => ["shell:unread", session.accountId.value] },
  );
  watch(
    () => unread.data.value ?? 0,
    (count) => inboxBadge.set(count),
    { immediate: true },
  );
}
