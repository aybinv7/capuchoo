import type { Account, Organization } from "@/domains/accounts/accounts.repository";
import { endpointHost } from "@/shared/api/endpoint";
import { useSession } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { useAccountRows, useContextApps, useOrganizationRows } from "./useContextQueries";
import { scopeOf } from "@/shared/workspace/focusApp";

export interface SwitcherAccount {
  account: Account;
  host: string;
  organizations: Organization[];
}

/** What the drawer shows: the context in one line, every account to switch to, and the apps. */
export function useDrawerContext() {
  const session = useSession();
  const workspace = useWorkspace();
  const accounts = useAccountRows();
  const organizations = useOrganizationRows();
  const apps = useContextApps();

  const switcher = computed<SwitcherAccount[]>(() =>
    (accounts.data.value ?? []).map((account) => ({
      account,
      host: endpointHost(account.endpoint),
      organizations: (organizations.data.value ?? []).filter(
        (org) => org.account_id === account.id,
      ),
    })),
  );

  const current = computed(() => {
    const entry = switcher.value.find((item) => item.account.id === session.accountId.value);
    if (!entry) return null;
    const organization =
      entry.organizations.find((org) => org.id === session.organizationId.value) ?? null;
    return { ...entry, organization };
  });

  function openApp(appId: string): void {
    const accountId = session.accountId.value;
    const organizationId = session.organizationId.value;
    if (!accountId || !organizationId) return;
    workspace.remember(scopeOf(accountId, organizationId), appId);
  }

  return {
    switcher,
    current,
    apps: computed(() => apps.data.value ?? []),
    appId: computed(() => workspace.app.value?.id ?? null),
    openApp,
    switchTo: session.switchTo,
  };
}
