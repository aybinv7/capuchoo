import type { AppRole } from "@capuchoo/core";
import { useStorage, type RemovableRef } from "@vueuse/core";
import { readonly, shallowRef, type DeepReadonly, type ShallowRef } from "vue";

const STORAGE_KEY = "capuchoo.workspace.apps";

/** The app every section of the bottom bar is about. */
export interface WorkspaceApp {
  id: string;
  accountId: string;
  name: string;
  bundleId: string;
  iconUrl: string | null;
  organizationId: string;
  /** The role the server grants this account on the app. */
  role: AppRole;
  prodRole: AppRole;
  /** The app's first build number shared by all its channels; null when each has its own builds. */
  sharedBuildsFrom: number | null;
}

export interface Workspace {
  app: Readonly<ShallowRef<DeepReadonly<WorkspaceApp> | null>>;
  select: (app: WorkspaceApp | null) => void;
  /** The app last opened in a scope (account and organization), so switching back reopens it. */
  rememberedFor: (scope: string) => string | null;
  remember: (scope: string, appId: string | null) => void;
}

const app = shallowRef<WorkspaceApp | null>(null);
let chosen: RemovableRef<Record<string, string>> | null = null;

function chosenRef(): RemovableRef<Record<string, string>> {
  chosen ??= useStorage<Record<string, string>>(STORAGE_KEY, {});
  return chosen;
}

/**
 * Which app the sections show. The shell resolves the remembered id against the synced rows, so a
 * role the server changes reaches the screens on the next sync without anyone choosing again.
 */
export function useWorkspace(): Workspace {
  return {
    app: readonly(app),
    select: (next) => {
      app.value = next;
    },
    rememberedFor: (scope) => chosenRef().value[scope] ?? null,
    remember: (scope, appId) => {
      const { [scope]: _previous, ...rest } = chosenRef().value;
      chosenRef().value = appId ? { ...rest, [scope]: appId } : rest;
    },
  };
}
