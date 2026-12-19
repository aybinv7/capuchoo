import { toSnapshot } from "@/domains/accounts/accounts.mappers";
import { markNeedsSignIn, saveSnapshot } from "@/domains/accounts/accounts.repository";
import { authApi } from "@/shared/api/auth";
import { ApiError } from "@/shared/api/errors";
import { rdb } from "@/shared/database";
import { credentialsOf, useSession } from "@/shared/session/useSession";
import { accountSync } from "@/shared/sync/accountSync";

/**
 * Installs how an account is synced and drives it for the account in context. A refused token
 * keeps the account and its rows, marked for a new sign-in, so the drawer can offer it without
 * retyping the server.
 */
export function useAccountSyncHandler(): void {
  const session = useSession();

  accountSync.provide(async ([accountId], signal) => {
    const found = credentialsOf(accountId);
    if (!found) {
      await markNeedsSignIn(rdb, accountId);
      throw new ApiError("signed out", 401);
    }
    const credentials = { ...found, signal };
    try {
      const [me, apps] = await Promise.all([authApi.me(credentials), authApi.apps(credentials)]);
      await saveSnapshot(rdb, accountId, toSnapshot(accountId, me, apps), new Date().toISOString());
    } catch (error) {
      if (error instanceof ApiError && error.failure === "unauthorized") {
        await session.expire(accountId);
        await markNeedsSignIn(rdb, accountId);
      }
      throw error;
    }
  });

  accountSync.use(
    () => {
      const id = session.accountId.value;
      return id ? [id] : null;
    },
    { drive: true },
  );
}
