import {
  getBuiltinVersion,
  getBundleVersion,
  getServedChannel,
  getVersionCode,
} from "@capuchoo/updater";
import { offerOf } from "@/shared/updates/offer";
import { reportSelfUpdate, selfUpdate, type SelfUpdateProblem } from "@/shared/updates/selfUpdate";

type Updater = ReturnType<typeof import("@capuchoo/updater/vue").useUpdater>;

/** The version and native build running now, and the channel the server last answered for. */
async function reportRunning(): Promise<void> {
  const [bundle, native, code, channel] = await Promise.all([
    getBundleVersion(),
    getBuiltinVersion(),
    getVersionCode(),
    getServedChannel(),
  ]);
  reportSelfUpdate({
    version: bundle === "builtin" ? (native ?? __APP_VERSION__) : bundle,
    native: native ? { version: native, code } : null,
    channel,
  });
}

function problemOf(updater: Updater): SelfUpdateProblem | null {
  if (updater.error.value) return { kind: "refused", detail: updater.error.value };
  if (updater.lastCheckError.value)
    return { kind: "unreachable", detail: updater.lastCheckError.value };
  return null;
}

/**
 * Mirrors the updater into the status the screens read. The channel is read again after every
 * answer, because the server may have moved this phone to another one since.
 */
export function useSelfUpdateStatus(updater: Updater): void {
  watchEffect(() => {
    reportSelfUpdate({
      checking: updater.isChecking.value,
      applying: updater.isDownloading.value,
      progress: updater.progress.value.percent / 100,
      checkedAt: updater.state.value.lastCheckedAt,
      offer: offerOf(updater.currentUpdate.value, selfUpdate.status.value.version),
      problem: problemOf(updater),
    });
  });
  watch(
    () => updater.state.value.lastCheckedAt,
    () => {
      reportRunning().catch((error: unknown) =>
        console.warn("[self-update] could not read what is running", error),
      );
    },
    { immediate: true },
  );
}
