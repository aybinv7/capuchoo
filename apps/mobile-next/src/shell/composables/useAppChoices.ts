import { useSession } from "@/shared/session/useSession";
import { scopeOf } from "@/shared/workspace/focusApp";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { useContextApps, useOrganizationRows } from "./useContextQueries";

/** The apps of the organization in context, which one is open, and how to open another. */
export function useAppChoices() {
  const session = useSession();
  const workspace = useWorkspace();
  const rows = useContextApps();
  const organizations = useOrganizationRows();

  function choose(appId: string): void {
    const accountId = session.accountId.value;
    const organizationId = session.organizationId.value;
    if (!accountId || !organizationId) return;
    workspace.remember(scopeOf(accountId, organizationId), appId);
  }

  return {
    apps: computed(() => rows.data.value ?? []),
    loaded: computed(() => rows.data.value !== undefined),
    selectedId: computed(() => workspace.app.value?.id ?? null),
    organization: computed(
      () =>
        organizations.data.value?.find(
          (row) =>
            row.account_id === session.accountId.value && row.id === session.organizationId.value,
        )?.name ?? null,
    ),
    choose,
  };
}
