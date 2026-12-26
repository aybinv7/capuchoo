import { listSelfDownloads } from "@/domains/downloads/downloads.repository";
import { getDatabase } from "@/shared/database";
import { downloads } from "@/shared/downloads/downloadBridge";
import { staleSelfDownloads } from "@/shared/downloads/selfArtefact";
import { selfUpdate } from "@/shared/updates/selfUpdate";

/**
 * Deletes the APKs of Capuchoo itself that have no use left, once the installed build is known and
 * again when a newer version is offered. The library never lists them, so nobody else would.
 */
export function useSelfDownloadCleanup(): void {
  async function clean(installed: number, offered: number | null): Promise<void> {
    const rows = await listSelfDownloads(getDatabase().db);
    for (const row of staleSelfDownloads(rows, installed, offered))
      await downloads.remove({ accountId: row.account_id, artefactId: row.artefact_id });
  }

  watch(
    () => {
      const { native, offer } = selfUpdate.status.value;
      return [native?.code ?? null, offer?.apk?.code ?? null] as const;
    },
    ([installed, offered]) => {
      if (installed === null) return;
      clean(installed, offered).catch((error: unknown) =>
        console.warn("[self-update] an old download could not be deleted", error),
      );
    },
    { immediate: true },
  );
}
