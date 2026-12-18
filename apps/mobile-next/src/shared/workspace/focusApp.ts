import { useSession } from "@/shared/session/useSession";
import { useWorkspace } from "./useWorkspace";

/** The key an app is remembered under: the same organization on two servers is two scopes. */
export function scopeOf(accountId: string, organizationId: string): string {
  return `${accountId}|${organizationId}`;
}

/**
 * Brings an app into context from anywhere - a notification, a link - by switching account and
 * organization and remembering the app there. The shell's resolver then selects it from synced
 * rows, exactly as if it had been picked in the drawer.
 */
export function useFocusApp() {
  const session = useSession();
  const workspace = useWorkspace();
  return (target: { accountId: string; organizationId: string; appId: string }): void => {
    workspace.remember(scopeOf(target.accountId, target.organizationId), target.appId);
    session.switchTo(target.accountId, target.organizationId);
  };
}
