import type { Ref } from "vue";
import { findDownload } from "@/domains/downloads/downloads.repository";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import {
  downloadProgress,
  fileKey,
  type DownloadKey,
  type DownloadRequest,
} from "@/shared/downloads/downloadBridge";
import { downloadState } from "@/shared/downloads/downloadState";
import { useInstalledPackages } from "@/shared/downloads/useInstalledPackages";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import type { Artefact } from "../utils/artefact";

/**
 * A native build on this phone: its library row, live progress and what is installed for the app.
 * Reads `download`. Only native builds download - an OTA bundle reaches a phone through its app.
 */
export function useBuildDownload(artefact: Ref<Artefact | null>) {
  const { app } = useWorkspace();
  const nativeId = computed(() =>
    artefact.value?.kind === "native" ? artefact.value.row.id : null,
  );

  const query = useReactiveQuery(
    async () => {
      const current = app.value;
      if (!current || !nativeId.value) return null;
      return findDownload(getDatabase().db, current.accountId, nativeId.value);
    },
    {
      tables: ["download"],
      queryKey: () => ["releases:download", app.value?.accountId, nativeId.value],
    },
  );

  const packageName = computed(() => query.data.value?.package_name ?? app.value?.bundleId ?? "");
  const installed = useInstalledPackages(() => (packageName.value ? [packageName.value] : []));

  const key = computed<DownloadKey | null>(() =>
    app.value && nativeId.value
      ? { accountId: app.value.accountId, artefactId: nativeId.value }
      : null,
  );

  const state = computed(() =>
    downloadState(
      query.data.value ?? null,
      key.value ? downloadProgress.value.get(fileKey(key.value)) : undefined,
      installed.packages.value.get(packageName.value),
    ),
  );

  const request = computed<DownloadRequest | null>(() => {
    const current = app.value;
    const build = artefact.value;
    if (!current || build?.kind !== "native") return null;
    return {
      accountId: current.accountId,
      artefactId: build.row.id,
      appId: current.id,
      appName: current.name,
      bundleId: current.bundleId,
      versionName: build.row.version_name,
      versionCode: build.row.version_code,
      flavour: build.row.flavour,
      expectedSha256: build.row.sha256,
      expectedBytes: build.row.size_bytes,
    };
  });

  return {
    supported: computed(() => nativeId.value !== null),
    state,
    key,
    request,
    packageName,
  };
}
