import type { AppRole } from "@capuchoo/core";
import { readonly, shallowRef, type DeepReadonly, type ShallowRef } from "vue";

/** The app every section of the bottom bar is about. */
export interface WorkspaceApp {
  id: string;
  name: string;
  bundleId: string;
  organizationId: string;
  /** The role the server grants this account on the app. */
  role: AppRole;
}

export interface Workspace {
  app: Readonly<ShallowRef<DeepReadonly<WorkspaceApp> | null>>;
  select: (app: WorkspaceApp | null) => void;
}

const app = shallowRef<WorkspaceApp | null>(null);

/**
 * The context the shell is in: which app the sections show. Accounts and organizations join it
 * when sign-in lands; until then nothing is selected and every section says how to start.
 */
export function useWorkspace(): Workspace {
  return {
    app: readonly(app),
    select: (next) => {
      app.value = next;
    },
  };
}
