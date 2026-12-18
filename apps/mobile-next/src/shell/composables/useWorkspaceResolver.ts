import type { App } from "@/domains/accounts/accounts.repository";
import { useSession } from "@/shared/session/useSession";
import { useWorkspace, type WorkspaceApp } from "@/shared/workspace/useWorkspace";
import { useContextApps, useOrganizationRows } from "./useContextQueries";

export function scopeOf(accountId: string, organizationId: string): string {
  return `${accountId}|${organizationId}`;
}

function toWorkspaceApp(app: App): WorkspaceApp {
  return {
    id: app.id,
    accountId: app.account_id,
    name: app.name,
    bundleId: app.bundle_id,
    organizationId: app.organization_id,
    role: app.role,
    prodRole: app.prod_role,
  };
}

/**
 * Turns the stored context into rows: an account without a chosen organization gets its first,
 * and the app remembered for the account and organization is looked up in what the last sync
 * wrote - so a role changed on the server reaches every screen without choosing the app again.
 * An organization with a single app opens it.
 */
export function useWorkspaceResolver(): void {
  const session = useSession();
  const workspace = useWorkspace();
  const organizations = useOrganizationRows();
  const apps = useContextApps();

  watchEffect(() => {
    const accountId = session.accountId.value;
    const rows = organizations.data.value;
    if (!accountId || !rows) return;
    const mine = rows.filter((row) => row.account_id === accountId);
    const first = mine[0];
    if (first && !mine.some((row) => row.id === session.organizationId.value))
      session.chooseOrganization(first.id);
  });

  watchEffect(() => {
    const accountId = session.accountId.value;
    const organizationId = session.organizationId.value;
    const rows = apps.data.value;
    if (!accountId || !organizationId) {
      workspace.select(null);
      return;
    }
    if (!rows) return;
    const remembered = workspace.rememberedFor(scopeOf(accountId, organizationId));
    const match =
      rows.find((row) => row.id === remembered) ?? (rows.length === 1 ? rows[0] : undefined);
    workspace.select(match ? toWorkspaceApp(match) : null);
  });
}
