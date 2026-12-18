import { APP_ROLE_ORDER, type AppRole } from "@capuchoo/core";
import { markRaw, type Component } from "vue";
import AdminIcon from "~icons/material-symbols/admin-panel-settings-outline-rounded";
import DeveloperIcon from "~icons/material-symbols/code-rounded";
import TesterIcon from "~icons/material-symbols/science-outline-rounded";
import ViewerIcon from "~icons/material-symbols/visibility-outline-rounded";
import { useAccess } from "@/shared/access/useAccess";

export interface RoleOption {
  role: AppRole;
  icon: Component;
}

const ICONS: Readonly<Record<AppRole, Component>> = {
  viewer: markRaw(ViewerIcon),
  tester: markRaw(TesterIcon),
  developer: markRaw(DeveloperIcon),
  admin: markRaw(AdminIcon),
};

/** The local role switch: any role, or none to follow what the server grants. */
export function useRoleSwitch() {
  const access = useAccess();
  const options: readonly RoleOption[] = APP_ROLE_ORDER.map((role) => ({
    role,
    icon: ICONS[role],
  }));

  return {
    options,
    override: access.override,
    serverRole: access.serverRole,
    choose: (role: AppRole | null) => access.setOverride(role),
  };
}
