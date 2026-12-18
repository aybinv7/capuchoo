import { isAppRole, roleRank, type AppRole } from "@capuchoo/core";
import { useStorage, type RemovableRef } from "@vueuse/core";
import { computed, type ComputedRef } from "vue";
import { useSession } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const STORAGE_KEY = "capuchoo.role-overrides";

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

let stored: RemovableRef<Record<string, AppRole>> | null = null;

function overridesRef(): RemovableRef<Record<string, AppRole>> {
  stored ??= useStorage<Record<string, AppRole>>(STORAGE_KEY, {}, undefined, {
    serializer: {
      read: (raw) => {
        try {
          const parsed: unknown = JSON.parse(raw);
          if (!parsed || typeof parsed !== "object") return {};
          return Object.fromEntries(
            Object.entries(parsed).filter((entry): entry is [string, AppRole] =>
              isAppRole(entry[1]),
            ),
          );
        } catch {
          return {};
        }
      },
      write: (value) => JSON.stringify(value),
    },
  });
  return stored;
}

const LOCAL = "local";

/**
 * What this phone lets the person see and try. The override is a free switch by design: it can sit
 * above the real role, and the server still refuses what the account may not do. That is why
 * `overridden` exists - the shell marks the screen while it holds, so a refusal reads as the role
 * it is and not as a broken app. Each account keeps its own override.
 */
export function useAccess(): Access {
  const { app } = useWorkspace();
  const { accountId } = useSession();
  const overrides = overridesRef();
  const key = computed(() => accountId.value ?? LOCAL);
  const serverRole = computed(() => app.value?.role ?? null);
  const override = computed(() => overrides.value[key.value] ?? null);
  const role = computed<AppRole>(() => override.value ?? serverRole.value ?? "viewer");

  return {
    role,
    serverRole,
    override,
    overridden: computed(() => override.value !== null && override.value !== serverRole.value),
    allows: (minimum) => roleRank(role.value) >= roleRank(minimum),
    setOverride: (next) => {
      const { [key.value]: _previous, ...rest } = overrides.value;
      overrides.value = next ? { ...rest, [key.value]: next } : rest;
    },
  };
}
