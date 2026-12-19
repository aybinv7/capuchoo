import {
  deleteAccount,
  listAccounts,
  listOrganizations,
  type Account,
  type Organization,
} from "@/domains/accounts/accounts.repository";
import { meApi } from "@/shared/api/me";
import { pushToken } from "@/shared/push/pushToken";
import { authApi } from "@/shared/api/auth";
import { endpointHost } from "@/shared/api/endpoint";
import { getDatabase, rdb, useReactiveQuery } from "@/shared/database";
import { credentialsOf, useSession } from "@/shared/session/useSession";
import { forgetAccountQueries } from "@/shared/query/queryClient";
import { accountSync } from "@/shared/sync/accountSync";

export interface AccountGroup {
  account: Account;
  host: string;
  organizations: Organization[];
  active: boolean;
}

/**
 * Every server this phone is signed in to, with its organizations, for the servers screen. Reads
 * `account` and `organization` in one query so a sync never shows one without the other.
 */
export function useAccounts() {
  const { t } = useI18n();
  const session = useSession();
  const dialog = useDialog();
  const snackbar = useSnackbar();

  const rows = useReactiveQuery(
    async () => {
      const db = getDatabase().db;
      const [accounts, organizations] = await Promise.all([
        listAccounts(db),
        listOrganizations(db),
      ]);
      return { accounts, organizations };
    },
    { tables: ["account", "organization"], queryKey: ["accounts:groups"] },
  );

  const groups = computed<AccountGroup[]>(() => {
    const data = rows.data.value;
    if (!data) return [];
    return data.accounts.map((account) => ({
      account,
      host: endpointHost(account.endpoint),
      organizations: data.organizations.filter((org) => org.account_id === account.id),
      active: account.id === session.accountId.value,
    }));
  });

  const running = accountSync.useRunning();
  const syncing = computed(() => running.value[0]?.[0] ?? null);

  function choose(accountId: string, organizationId: string) {
    session.switchTo(accountId, organizationId);
  }

  async function refresh(accountId: string) {
    try {
      await accountSync.run(accountId);
    } catch {
      void snackbar.show({ message: t("accounts.syncFailed") });
    }
  }

  /**
   * Signing out of one server touches only that server: its token is revoked when the server can
   * be reached, and its rows go either way, so a dead server never traps an account on the phone.
   */
  async function signOut(group: AccountGroup) {
    const confirmed = await dialog.confirm({
      headline: t("accounts.signOut.headline", { host: group.host }),
      text: t("accounts.signOut.text", { email: group.account.email }),
      confirmLabel: t("accounts.signOut.confirm"),
      dismissLabel: t("accounts.signOut.cancel"),
      destructive: true,
    });
    if (!confirmed) return;

    const credentials = credentialsOf(group.account.id);
    const token = pushToken.current.value;
    if (credentials && token) await meApi.unregisterPush(credentials, token).catch(() => undefined);
    if (credentials) await authApi.logout(credentials).catch(() => undefined);
    await deleteAccount(rdb, group.account.id);
    await session.forget(group.account.id);
    forgetAccountQueries(group.account.id);
    void snackbar.show({ message: t("accounts.signOut.done", { host: group.host }) });
  }

  return { groups, syncing, loading: rows.loading, choose, refresh, signOut };
}
