import { isAppRole, roleRank, type AppRole } from "@capuchoo/core";
import { useStorage, type RemovableRef } from "@vueuse/core";
import { computed, type ComputedRef } from "vue";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const STORAGE_KEY = "capuchoo.role-override";

export interface Access {
  /** The role the screens act on: the local override when one is set, the server's otherwise. */
  role: ComputedRef<AppRole>;
  serverRole: ComputedRef<AppRole | null>;
  override: ComputedRef<AppRole | null>;
  /** True while the screens show a role other than the one the server grants. */
  overridden: ComputedRef<boolean>;
  allows: (minimum: AppRole) => boolean;
  setOverride: (role: AppRole | null) => void;
}

let stored: RemovableRef<AppRole | null> | null = null;

function overrideRef(): RemovableRef<AppRole | null> {
  stored ??= useStorage<AppRole | null>(STORAGE_KEY, null, undefined, {
    serializer: {
      read: (raw) => (isAppRole(raw) ? raw : null),
      write: (value) => value ?? "",
    },
  });
  return stored;
}

/**
 * What this phone lets the person see and try. The override is a free switch by design: it can sit
 * above the real role, and the server still refuses what the account may not do. That is why
 * `overridden` exists - the shell marks the screen while it holds, so a refusal reads as the role
 * it is and not as a broken app.
 */
export function useAccess(): Access {
  const { app } = useWorkspace();
  const local = overrideRef();
  const serverRole = computed(() => app.value?.role ?? null);
  const override = computed(() => local.value);
  const role = computed<AppRole>(() => local.value ?? serverRole.value ?? "viewer");

  return {
    role,
    serverRole,
    override,
    overridden: computed(() => local.value !== null && local.value !== serverRole.value),
    allows: (minimum) => roleRank(role.value) >= roleRank(minimum),
    setOverride: (next) => {
      local.value = next;
    },
  };
}
