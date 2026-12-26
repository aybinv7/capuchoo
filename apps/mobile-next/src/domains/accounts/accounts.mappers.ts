import { isAppRole } from "@capuchoo/core";
import type { MeResponse, ServerApp } from "@/shared/api/types";
import type { AppTable, OrganizationTable } from "@/shared/database/schema";

export interface AccountSnapshot {
  fullName: string;
  instanceAdmin: boolean;
  organizations: OrganizationTable[];
  apps: AppTable[];
}

/**
 * `/auth/me` names the organizations, `/apps?counts=1` the apps with their counts. An app the
 * server lists without a role is one this account cannot act on, so it is not kept.
 */
export function toSnapshot(accountId: string, me: MeResponse, apps: ServerApp[]): AccountSnapshot {
  return {
    fullName: me.user.full_name ?? "",
    instanceAdmin: me.user.role === "instance_admin",
    organizations: me.organizations.map((org) => ({
      account_id: accountId,
      id: org.id,
      name: org.name,
      slug: org.slug,
      role: org.role ?? null,
    })),
    apps: apps.flatMap((app) =>
      isAppRole(app.role)
        ? [
            {
              account_id: accountId,
              id: app.id,
              organization_id: app.organization_id,
              bundle_id: app.app_id,
              name: app.name,
              platform: app.platform,
              role: app.role,
              prod_role: isAppRole(app.prod_role) ? app.prod_role : "admin",
              icon_url: app.icon_url ?? null,
              channel_count: app.counts?.channels ?? 0,
              device_count: app.counts?.devices ?? 0,
              native_count: app.counts?.natives ?? 0,
              bundle_count: app.counts?.bundles ?? 0,
              shared_builds_from: app.shared_builds_from ?? null,
            },
          ]
        : [],
    ),
  };
}
