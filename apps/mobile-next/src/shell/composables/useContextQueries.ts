import {
  listAccounts,
  listApps,
  listOrganizations,
  type App,
} from "@/domains/accounts/accounts.repository";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import { useSession } from "@/shared/session/useSession";

/** Every account row, for the switcher. Reads `account`. */
export function useAccountRows() {
  return useReactiveQuery(() => listAccounts(getDatabase().db), {
    tables: ["account"],
    queryKey: ["shell:accounts"],
  });
}

/** Every organization of every account, for the switcher. Reads `organization`. */
export function useOrganizationRows() {
  return useReactiveQuery(() => listOrganizations(getDatabase().db), {
    tables: ["organization"],
    queryKey: ["shell:organizations"],
  });
}

/** The apps of the organization in context. Reads `app`. */
export function useContextApps() {
  const session = useSession();
  return useReactiveQuery(
    (): Promise<App[]> => {
      const accountId = session.accountId.value;
      const organizationId = session.organizationId.value;
      return accountId && organizationId
        ? listApps(getDatabase().db, accountId, organizationId)
        : Promise.resolve([]);
    },
    {
      tables: ["app"],
      queryKey: () => ["shell:apps", session.accountId.value, session.organizationId.value],
    },
  );
}
