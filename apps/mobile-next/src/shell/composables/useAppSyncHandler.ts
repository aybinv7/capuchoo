import { useDocumentVisibility } from "@vueuse/core";
import { toCatalog } from "@/domains/catalog/catalog.mappers";
import { saveCatalog } from "@/domains/catalog/catalog.repository";
import { catalogApi } from "@/shared/api/catalog";
import { ApiError } from "@/shared/api/http";
import { rdb } from "@/shared/database";
import { credentialsOf } from "@/shared/session/useSession";
import { appSyncKey, provideAppSync, syncApp } from "@/shared/sync/appSync";
import { toBuild } from "@/domains/builds/builds.mappers";
import { saveBuilds } from "@/domains/builds/builds.repository";
import { buildsApi } from "@/shared/api/builds";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const STALE_AFTER_MS = 30_000;

function splitKey(key: string): [string, string] {
  const at = key.lastIndexOf("|");
  return [key.slice(0, at), key.slice(at + 1)];
}

/**
 * Installs how an app's catalogue is synced - artefacts (with channels), stats and the latest
 * builds in parallel; the catalogue in one transaction, builds after it, and a server without the
 * builds endpoint still syncs its catalogue - and runs it when the app in context changes and when the phone
 * comes back after half a minute away.
 */
export function useAppSyncHandler(): void {
  const workspace = useWorkspace();
  const lastSynced = new Map<string, number>();

  provideAppSync(async (key) => {
    const [accountId, appId] = splitKey(key);
    const credentials = credentialsOf(accountId);
    if (!credentials) throw new ApiError("signed out", 401);
    const [artefacts, stats, builds] = await Promise.all([
      catalogApi.artefacts(credentials, appId),
      catalogApi.stats(credentials, appId),
      buildsApi.list(credentials, appId).catch((error: unknown) => {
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
    lastSynced.set(key, Date.now());
  });

  function run(): void {
    const app = workspace.app.value;
    if (!app) return;
    syncApp(appSyncKey(app.accountId, app.id)).catch((error: unknown) => {
      console.warn("[sync] app sync failed", app.id, error);
    });
  }

  watch(() => workspace.app.value?.id, run, { immediate: true });

  const visibility = useDocumentVisibility();
  watch(visibility, (state) => {
    const app = workspace.app.value;
    if (state !== "visible" || !app) return;
    if (Date.now() - (lastSynced.get(appSyncKey(app.accountId, app.id)) ?? 0) > STALE_AFTER_MS)
      run();
  });
}
