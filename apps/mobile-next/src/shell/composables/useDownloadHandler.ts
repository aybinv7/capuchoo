import type { PluginListenerHandle } from "@capacitor/core";
import {
  findDownload,
  markDownload,
  pauseInterrupted,
  queueDownload,
  removeDownload,
} from "@/domains/downloads/downloads.repository";
import { catalogApi } from "@/shared/api/catalog";
import { ApiError } from "@/shared/api/http";
import { rdb } from "@/shared/database";
import {
  fileKey,
  InstallPermissionError,
  provideDownloads,
  reportProgress,
  type DownloadKey,
  type DownloadRequest,
} from "@/shared/downloads/downloadBridge";
import { installEvents } from "@/shared/downloads/installEvents";
import { CapuchooDevice, deviceAvailable, failureCode } from "@/shared/native/device";
import { credentialsOf } from "@/shared/session/useSession";

const now = () => new Date().toISOString();

/**
 * The download queue and the install hand-off, installed once by the shell.
 *
 * A download fetches a fresh short-lived link, then lets the plugin stream it to the library. A
 * link that expires mid-file is re-fetched once and the same part resumes. A cancel leaves the
 * part on disk and the row paused, so Resume continues where it stopped; Delete removes both.
 * Downloads that were running when the app died come back paused - never silently restarted.
 */
export function useDownloadHandler(): void {
  const handles: Promise<PluginListenerHandle>[] = [];
  const keyToRow = new Map<string, DownloadKey>();

  if (deviceAvailable()) {
    pauseInterrupted(rdb, now()).catch((error: unknown) => {
      console.warn("[downloads] could not pause interrupted downloads", error);
    });
    handles.push(
      CapuchooDevice.addListener("downloadProgress", (event) => {
        if (keyToRow.has(event.key))
          reportProgress(event.key, { bytes: event.bytes, total: event.total });
      }),
      CapuchooDevice.addListener("installStatus", (event) => installEvents.record(event)),
    );
  }

  async function link(key: DownloadKey): Promise<string> {
    const credentials = credentialsOf(key.accountId);
    if (!credentials) throw new ApiError("signed out", 401);
    return (await catalogApi.nativeDownload(credentials, key.artefactId)).url;
  }

  async function fetchFile(key: DownloadKey, expectedSha256: string | null): Promise<void> {
    const file = fileKey(key);
    keyToRow.set(file, key);
    await markDownload(rdb, key.accountId, key.artefactId, { status: "downloading" }, now());
    try {
      let attempt = 0;
      for (;;) {
        try {
          const result = await CapuchooDevice.download({
            key: file,
            url: await link(key),
            expectedSha256: expectedSha256 ?? undefined,
          });
          await markDownload(
            rdb,
            key.accountId,
            key.artefactId,
            {
              status: "ready",
              bytes: result.bytes,
              error: null,
              package_name: result.packageName,
              signing_cert_sha256: result.signingCertSha256 ?? null,
            },
            now(),
          );
          return;
        } catch (error) {
          if (failureCode(error) === "expired" && attempt === 0) {
            attempt += 1;
            continue;
          }
          throw error;
        }
      }
    } catch (error) {
      const code = failureCode(error);
      const message = error instanceof Error ? error.message : String(error);
      await markDownload(
        rdb,
        key.accountId,
        key.artefactId,
        code === "cancelled"
          ? { status: "paused", error: null }
          : { status: "failed", error: code === "checksum" ? "checksum" : message },
        now(),
      );
      if (code !== "cancelled") throw error;
    } finally {
      keyToRow.delete(file);
      reportProgress(file, null);
    }
  }

  provideDownloads({
    async start(request: DownloadRequest) {
      if (!deviceAvailable()) throw new Error("downloads need the Android app");
      await queueDownload(
        rdb,
        {
          account_id: request.accountId,
          artefact_id: request.artefactId,
          app_id: request.appId,
          app_name: request.appName,
          bundle_id: request.bundleId,
          version_name: request.versionName,
          version_code: request.versionCode,
          flavour: request.flavour,
          expected_sha256: request.expectedSha256,
          expected_bytes: request.expectedBytes,
        },
        now(),
      );
      const row = await findDownload(rdb, request.accountId, request.artefactId);
      if (!row || row.status === "ready" || row.status === "downloading") return;
      await fetchFile(request, row.expected_sha256);
    },

    async cancel(key) {
      if (deviceAvailable()) await CapuchooDevice.cancelDownload({ key: fileKey(key) });
    },

    async remove(key) {
      if (deviceAvailable()) await CapuchooDevice.deleteDownload({ key: fileKey(key) });
      await removeDownload(rdb, key.accountId, key.artefactId);
    },

    async install(key) {
      if (!deviceAvailable()) throw new Error("installing needs the Android app");
      const row = await findDownload(rdb, key.accountId, key.artefactId);
      if (row?.status !== "ready") throw new Error("only a finished download can be installed");
      const { allowed } = await CapuchooDevice.canInstall();
      if (!allowed) {
        await CapuchooDevice.openInstallSettings();
        throw new InstallPermissionError();
      }
      installEvents.begin(fileKey(key));
      try {
        await CapuchooDevice.install({ key: fileKey(key) });
      } catch (error) {
        installEvents.end();
        if (failureCode(error) === "missing")
          await markDownload(
            rdb,
            key.accountId,
            key.artefactId,
            { status: "failed", error: "missing" },
            now(),
          );
        throw error;
      }
    },
  });

  onScopeDispose(() => {
    for (const handle of handles) void handle.then((h) => h.remove());
  });
}
