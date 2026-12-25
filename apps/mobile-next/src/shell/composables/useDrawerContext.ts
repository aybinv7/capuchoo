import type { Account, Organization } from "@/domains/accounts/accounts.repository";
import { endpointHost } from "@/shared/api/endpoint";
import { useSession } from "@/shared/session/useSession";
import { useAccountRows, useOrganizationRows } from "./useContextQueries";

export interface SwitcherAccount {
  account: Account;
  host: string;
  organizations: Organization[];
}

/** What the drawer shows: the context in one line and every account to switch to. */
export function useDrawerContext() {
  const session = useSession();
  const accounts = useAccountRows();
  const organizations = useOrganizationRows();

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

  return {
    switcher,
    current,
    switchTo: session.switchTo,
  };
}
