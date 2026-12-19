import { toCatalog } from "@/domains/catalog/catalog.mappers";
import { saveCatalog } from "@/domains/catalog/catalog.repository";
import { toBuild } from "@/domains/builds/builds.mappers";
import { saveBuilds } from "@/domains/builds/builds.repository";
import { buildsApi } from "@/shared/api/builds";
import { catalogApi } from "@/shared/api/catalog";
import { ApiError } from "@/shared/api/errors";
import { rdb } from "@/shared/database";
import { credentialsOf } from "@/shared/session/useSession";
import { appSync } from "@/shared/sync/appSync";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/**
 * Installs how an app's catalogue is synced - artefacts (with channels), stats and the latest
 * builds in parallel; the catalogue in one transaction, builds after it, and a server without the
 * builds endpoint still syncs its catalogue - and drives it for the app in context.
 */
export function useAppSyncHandler(): void {
  const workspace = useWorkspace();

  appSync.provide(async ([accountId, appId], signal) => {
    const found = credentialsOf(accountId);
    if (!found) throw new ApiError("signed out", 401);
    const credentials = { ...found, signal };
    const [artefacts, stats, builds] = await Promise.all([
      catalogApi.artefacts(credentials, appId),
      catalogApi.stats(credentials, appId),
      buildsApi.list(credentials, appId).catch((error: unknown) => {
        if (signal.aborted) throw error;
        console.warn("[sync] builds unavailable", appId, error);
        return null;
      }),
    ]);
    const at = new Date().toISOString();
    await saveCatalog(rdb, accountId, appId, toCatalog(accountId, appId, artefacts, stats, at));
    if (builds)
      await saveBuilds(
        rdb,
        accountId,
        appId,
        builds.map((row) => toBuild(accountId, row)),
      );
  });

  appSync.use(
    () => {
      const app = workspace.app.value;
      return app ? [app.accountId, app.id] : null;
    },
    { drive: true },
  );
}
