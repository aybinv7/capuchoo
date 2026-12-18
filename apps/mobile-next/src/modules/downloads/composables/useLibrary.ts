import { listDownloads, type Download } from "@/domains/downloads/downloads.repository";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import { downloadProgress, fileKey } from "@/shared/downloads/downloadBridge";
import { downloadState, type DownloadState } from "@/shared/downloads/downloadState";
import { useInstalledPackages } from "@/shared/downloads/useInstalledPackages";
import { CapuchooDevice, deviceAvailable } from "@/shared/native/device";

export interface LibraryItem {
  row: Download;
  state: DownloadState;
  packageName: string;
}

export interface LibraryGroup {
  appName: string;
  bundleId: string;
  items: LibraryItem[];
}

/**
 * The phone's APK library across every account: each file with where it stands - downloading,
 * paused, ready, and against what Android has installed. Reads `download`.
 */
export function useLibrary() {
  const query = useReactiveQuery(() => listDownloads(getDatabase().db), {
    tables: ["download"],
    queryKey: ["downloads:library"],
    debounce: 50,
  });
  const rows = computed(() => query.data.value ?? []);
  const installed = useInstalledPackages(() =>
    rows.value.map((row) => row.package_name ?? row.bundle_id),
  );

  const groups = computed<LibraryGroup[]>(() => {
    const byApp = new Map<string, LibraryGroup>();
    for (const row of rows.value) {
      const packageName = row.package_name ?? row.bundle_id;
      const key = `${row.account_id}|${row.app_id}`;
      let group = byApp.get(key);
      if (!group) {
        group = { appName: row.app_name, bundleId: row.bundle_id, items: [] };
        byApp.set(key, group);
      }
      group.items.push({
        row,
        packageName,
        state: downloadState(
          row,
          downloadProgress.value.get(
            fileKey({ accountId: row.account_id, artefactId: row.artefact_id }),
          ),
          installed.packages.value.get(packageName),
        ),
      });
    }
    return [...byApp.values()];
  });

  const usedBytes = computed(() =>
    rows.value.reduce((sum, row) => sum + (row.status === "ready" ? row.bytes : 0), 0),
  );
  const freeBytes = ref<number | null>(null);

  async function readFreeSpace(): Promise<void> {
    if (!deviceAvailable()) return;
    try {
      freeBytes.value = (await CapuchooDevice.files({ keys: [] })).freeBytes;
    } catch (error) {
      console.warn("[downloads] free space unavailable", error);
    }
  }
  watch(() => rows.value.length, readFreeSpace, { immediate: true });

  return {
    groups,
    loading: query.loading,
    usedBytes,
    freeBytes,
    available: deviceAvailable(),
  };
}
