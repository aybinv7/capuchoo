import { countUnread, saveInbox, toInboxRows } from "@/domains/inbox/inbox.repository";
import { ApiError } from "@/shared/api/errors";
import { meApi } from "@/shared/api/me";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { inboxBadge } from "@/shared/inbox/inboxBadge";
import { credentialsOf, useSession } from "@/shared/session/useSession";
import { inboxSync } from "@/shared/sync/inboxSync";

/**
 * Installs the inbox sync (the latest hundred notifications of an account, replacing its rows),
 * drives it for the account in context, and keeps the bell's count. A push arriving runs it too,
 * from the push handler.
 */
export function useInboxHandler(): void {
  const session = useSession();

  inboxSync.provide(async ([accountId], signal) => {
    const found = credentialsOf(accountId);
    if (!found) throw new ApiError("signed out", 401);
    const rows = await meApi.notifications({ ...found, signal }, 100);
    await saveInbox(rdb, accountId, toInboxRows(accountId, rows));
  });

  inboxSync.use(
    () => {
      const id = session.accountId.value;
      return id ? [id] : null;
    },
    { drive: true },
  );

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
