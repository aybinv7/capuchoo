import { useDocumentVisibility } from "@vueuse/core";
import { toSnapshot } from "@/domains/accounts/accounts.mappers";
import { markNeedsSignIn, saveSnapshot } from "@/domains/accounts/accounts.repository";
import { authApi } from "@/shared/api/auth";
import { ApiError } from "@/shared/api/http";
import { rdb } from "@/shared/database";
import { credentialsOf, useSession } from "@/shared/session/useSession";
import { provideAccountSync, syncAccount } from "@/shared/sync/accountSync";

const STALE_AFTER_MS = 60_000;

/**
 * Installs how an account is synced, and when: on start, on every switch of account, and when the
 * app comes back to the foreground after a minute away. A refused token keeps the account and its
 * rows, marked for a new sign-in, so the drawer can offer it without retyping the server.
 */
export function useAccountSyncHandler(): void {
  const session = useSession();
  const lastSynced = new Map<string, number>();

  provideAccountSync(async (accountId) => {
    const credentials = credentialsOf(accountId);
    if (!credentials) {
      await markNeedsSignIn(rdb, accountId);
      throw new ApiError("signed out", 401);
    }
    try {
      const [me, apps] = await Promise.all([authApi.me(credentials), authApi.apps(credentials)]);
      await saveSnapshot(rdb, accountId, toSnapshot(accountId, me, apps), new Date().toISOString());
      lastSynced.set(accountId, Date.now());
    } catch (error) {
      if (error instanceof ApiError && error.failure === "unauthorized") {
        await session.expire(accountId);
        await markNeedsSignIn(rdb, accountId);
      }
      throw error;
    }
  });

  function run(accountId: string | null): void {
    if (!accountId) return;
    syncAccount(accountId).catch((error: unknown) => {
      console.warn("[sync] account sync failed", accountId, error);
    });
  }

  watch(session.accountId, run, { immediate: true });

  const visibility = useDocumentVisibility();
  watch(visibility, (state) => {
    const id = session.accountId.value;
    if (state !== "visible" || !id) return;
    if (Date.now() - (lastSynced.get(id) ?? 0) > STALE_AFTER_MS) run(id);
  });
}
