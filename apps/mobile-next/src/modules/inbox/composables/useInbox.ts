import { findApp } from "@/domains/accounts/accounts.repository";
import {
  listInbox,
  markInboxRead,
  parseData,
  type InboxEntry,
} from "@/domains/inbox/inbox.repository";
import { meApi } from "@/shared/api/me";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { useOpenNotification } from "@/shared/inbox/useOpenNotification";
import { pushControl } from "@/shared/push/pushControl";
import { credentialsOf, useSession } from "@/shared/session/useSession";
import { inboxSyncState, syncInbox } from "@/shared/sync/inboxSync";

export interface InboxItem {
  entry: InboxEntry;
  data: Record<string, string>;
  unread: boolean;
}

export interface InboxDay {
  key: string;
  items: InboxItem[];
}

function dayKey(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/**
 * The account in context's inbox, by day, newest first. Reading an entry marks it read here at
 * once and on the server in the background; the next sync settles any disagreement. Reads
 * `notification`.
 */
export function useInbox() {
  const session = useSession();
  const snackbar = useSnackbar();
  const failure = useApiFailure();
  const openNotification = useOpenNotification();

  const query = useReactiveQuery(
    async () => {
      const accountId = session.accountId.value;
      return accountId ? listInbox(getDatabase().db, accountId) : [];
    },
    {
      tables: ["notification"],
      queryKey: () => ["inbox:list", session.accountId.value],
      debounce: 50,
    },
  );

  const days = computed<InboxDay[]>(() => {
    const out: InboxDay[] = [];
    for (const entry of query.data.value ?? []) {
      const key = dayKey(entry.created_at);
      let day = out.at(-1);
      if (day?.key !== key) {
        day = { key, items: [] };
        out.push(day);
      }
      day.items.push({ entry, data: parseData(entry.data), unread: entry.read_at === null });
    }
    return out;
  });
  const unread = computed(
    () => (query.data.value ?? []).filter((row) => row.read_at === null).length,
  );
  const syncing = computed(
    () => inboxSyncState.value.running && inboxSyncState.value.key === session.accountId.value,
  );

  async function refresh(): Promise<void> {
    const accountId = session.accountId.value;
    if (!accountId) return;
    try {
      await syncInbox(accountId);
    } catch (error) {
      void snackbar.show({ message: failure.describe(error) });
    }
  }

  function tellServer(accountId: string, ids: readonly string[] | "all"): void {
    const credentials = credentialsOf(accountId);
    if (!credentials) return;
    meApi.markRead(credentials, ids).catch((error: unknown) => {
      console.warn("[inbox] could not mark read on the server", error);
    });
  }

  async function markAllRead(): Promise<void> {
    const accountId = session.accountId.value;
    if (!accountId || unread.value === 0) return;
    await markInboxRead(rdb, accountId, "all", new Date().toISOString());
    tellServer(accountId, "all");
  }

  async function openItem(item: InboxItem): Promise<boolean> {
    const accountId = item.entry.account_id;
    if (item.unread) {
      await markInboxRead(rdb, accountId, [item.entry.id], new Date().toISOString());
      tellServer(accountId, [item.entry.id]);
    }
    const app = item.entry.app_id
      ? await findApp(getDatabase().db, accountId, item.entry.app_id)
      : null;
    return openNotification(
      app ? { accountId, organizationId: app.organization_id, appId: app.id } : null,
      item.entry.kind,
      item.data,
    );
  }

  return {
    days,
    unread,
    syncing,
    loading: query.loading,
    signedIn: computed(() => session.accountId.value !== null),
    push: pushControl.permission,
    enablePush: () => pushControl.enable(),
    refresh,
    markAllRead,
    openItem,
  };
}
