import { readonly, shallowRef } from "vue";

/**
 * Whether this phone can be pushed to. `unavailable` is a browser; `unconfigured` a build without
 * the Firebase configuration, which only a new build fixes; `failed` Firebase refusing to register.
 */
export type PushPermission =
  | "unknown"
  | "granted"
  | "prompt"
  | "denied"
  | "unavailable"
  | "unconfigured"
  | "failed";

const permission = shallowRef<PushPermission>("unknown");
let enable: (() => Promise<void>) | null = null;

/** The shell owns registration; the inbox only offers to turn it on. */
export const pushControl = {
  permission: readonly(permission),
  setPermission(next: PushPermission): void {
    permission.value = next;
  },
  provide(next: () => Promise<void>): void {
    enable = next;
  },
  enable(): Promise<void> {
    return enable ? enable() : Promise.resolve();
  },
};
