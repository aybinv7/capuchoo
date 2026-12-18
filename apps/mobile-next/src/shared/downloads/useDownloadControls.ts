import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { CapuchooDevice, failureCode } from "@/shared/native/device";
import {
  downloads,
  InstallPermissionError,
  type DownloadKey,
  type DownloadRequest,
} from "./downloadBridge";

/**
 * The actions behind `DownloadAction`, with their failures turned into sentences. The library and
 * a build's page both use it, so a refusal reads the same wherever it was pressed.
 */
export function useDownloadControls() {
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const dialog = useDialog();
  const failure = useApiFailure();
  const busy = ref<string | null>(null);

  function say(message: string) {
    void snackbar.show({ message });
  }

  async function guarded(key: string, action: () => Promise<void>): Promise<void> {
    if (busy.value === key) return;
    busy.value = key;
    try {
      await action();
    } finally {
      if (busy.value === key) busy.value = null;
    }
  }

  function download(request: DownloadRequest): void {
    void downloads.start(request).catch((error: unknown) => {
      const code = failureCode(error);
      if (code === "cancelled") return;
      if (code === "checksum") say(t("downloads.failed.checksum"));
      else if (code === "expired") say(t("downloads.failed.expired"));
      else say(failure.describe(error));
    });
  }

  function cancel(key: DownloadKey): void {
    void downloads.cancel(key).catch((error: unknown) => say(failure.describe(error)));
  }

  function install(key: DownloadKey): Promise<void> {
    return guarded(key.artefactId, async () => {
      try {
        await downloads.install(key);
      } catch (error) {
        if (error instanceof InstallPermissionError) say(t("downloads.permission"));
        else if (failureCode(error) === "missing") say(t("downloads.failed.missing"));
        else say(failure.describe(error));
      }
    });
  }

  function uninstall(packageName: string): Promise<void> {
    return guarded(packageName, async () => {
      const confirmed = await dialog.confirm({
        headline: t("downloads.uninstall.headline"),
        text: t("downloads.uninstall.text", { packageName }),
        confirmLabel: t("downloads.uninstall.confirm"),
        dismissLabel: t("downloads.dismiss"),
        destructive: true,
      });
      if (!confirmed) return;
      try {
        await CapuchooDevice.uninstall({ packageName });
      } catch (error) {
        say(failure.describe(error));
      }
    });
  }

  function open(packageName: string): void {
    void CapuchooDevice.open({ packageName })
      .then(({ opened }) => {
        if (!opened) say(t("downloads.cannotOpen"));
      })
      .catch((error: unknown) => say(failure.describe(error)));
  }

  function remove(key: DownloadKey, version: string): Promise<void> {
    return guarded(key.artefactId, async () => {
      const confirmed = await dialog.confirm({
        headline: t("downloads.remove.headline", { version }),
        text: t("downloads.remove.text"),
        confirmLabel: t("downloads.remove.confirm"),
        dismissLabel: t("downloads.dismiss"),
        destructive: true,
      });
      if (!confirmed) return;
      try {
        await downloads.remove(key);
      } catch (error) {
        say(failure.describe(error));
      }
    });
  }

  return { busy, download, cancel, install, uninstall, open, remove };
}
