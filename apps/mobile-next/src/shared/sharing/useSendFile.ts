import { apkFileName } from "@capuchoo/core";
import { useDocumentVisibility } from "@vueuse/core";
import { findDownload } from "@/domains/downloads/downloads.repository";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import {
  downloadProgress,
  downloads,
  fileKey,
  type DownloadRequest,
} from "@/shared/downloads/downloadBridge";
import { downloadState } from "@/shared/downloads/downloadState";
import { useDownloadControls } from "@/shared/downloads/useDownloadControls";
import { deviceAvailable, failureCode, isUnimplemented } from "@/shared/native/device";

/**
 * Sends a build's APK through Android's share sheet. A build that is not on the phone goes through
 * the download library first, and its share sheet opens when the file is ready - unless the person
 * went elsewhere meanwhile, which Android would refuse and they no longer expect. Reads `download`.
 */
export function useSendFile(file: MaybeRefOrGetter<DownloadRequest | null>) {
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const failure = useApiFailure();
  const controls = useDownloadControls();
  const visibility = useDocumentVisibility();
  const waiting = ref<string | null>(null);
  const sending = ref(false);

  const query = useReactiveQuery(
    async () => {
      const current = toValue(file);
      if (!current) return null;
      return findDownload(getDatabase().db, current.accountId, current.artefactId);
    },
    {
      tables: ["download"],
      queryKey: () => ["share:file", toValue(file)?.accountId, toValue(file)?.artefactId],
    },
  );

  const state = computed(() => {
    const current = toValue(file);
    const row = query.data.value;
    return downloadState(
      row && row.artefact_id === current?.artefactId ? row : null,
      current ? downloadProgress.value.get(fileKey(current)) : undefined,
      undefined,
    );
  });

  async function handOver(request: DownloadRequest): Promise<void> {
    if (sending.value) return;
    sending.value = true;
    try {
      await downloads.share(request, {
        fileName: apkFileName(request.appName, request.versionName),
        title: t("share.file.title", { app: request.appName }),
      });
    } catch (error) {
      void snackbar.show({
        message: isUnimplemented(error)
          ? t("share.file.needsUpdate")
          : failureCode(error) === "missing"
            ? t("downloads.failed.missing")
            : failure.describe(error),
      });
    } finally {
      sending.value = false;
    }
  }

  function send(): void {
    const request = toValue(file);
    if (!request) return;
    if (state.value.kind === "ready") {
      void handOver(request);
      return;
    }
    waiting.value = fileKey(request);
    if (state.value.kind !== "downloading") controls.download(request);
  }

  function pause(): void {
    waiting.value = null;
    const request = toValue(file);
    if (request) controls.cancel(request);
  }

  watch(
    () => [state.value.kind, visibility.value] as const,
    ([kind, visible]) => {
      const request = toValue(file);
      if (!waiting.value || !request) return;
      if (waiting.value !== fileKey(request) || visible !== "visible") {
        waiting.value = null;
        return;
      }
      if (kind === "failed") waiting.value = null;
      if (kind !== "ready") return;
      waiting.value = null;
      void handOver(request);
    },
  );

  return {
    available: deviceAvailable(),
    state,
    sending: readonly(sending),
    send,
    pause,
    /** The sheet closed: the download goes on in the library, nothing opens when it ends. */
    forget: () => {
      waiting.value = null;
    },
  };
}
