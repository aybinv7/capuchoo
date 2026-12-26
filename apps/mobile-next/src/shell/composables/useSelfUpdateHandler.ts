import { Capacitor } from "@capacitor/core";
import { getPlatform, getUpdaterConfig, verifyUpdateSignature } from "@capuchoo/updater";
import { selfUpdates } from "@/app/selfUpdate.config";
import { selfArtefactId } from "@/shared/downloads/selfArtefact";
import { clearCookies } from "@/shared/native/cookies";
import { provideSelfUpdate, reportSelfUpdate, selfUpdate } from "@/shared/updates/selfUpdate";
import { useSelfDownloadCleanup } from "./useSelfDownloadCleanup";
import { useSelfUpdateStatus } from "./useSelfUpdateStatus";

type Updater = ReturnType<typeof import("@capuchoo/updater/vue").useUpdater>;

/**
 * Capuchoo updating itself. The updater checks, and applies web bundles; a native version goes
 * through Capuchoo's own download queue and installer, like any app it installs, which is what
 * gives it a notification, Pause and Resume. Both are run from one sheet: a required update opens
 * it, one found by hand opens it, and one found in the background is announced first. Nothing
 * runs without a configured server.
 */
export function useSelfUpdateHandler(): void {
  if (!selfUpdates.enabled || !Capacitor.isNativePlatform()) return;

  const snackbar = useSnackbar();
  const { t } = useI18n();
  const scope = effectScope();
  onScopeDispose(() => scope.stop());
  const announced = new Set<string>();
  let askedByHand = false;

  async function announce(version: string): Promise<void> {
    const result = await snackbar.show({
      message: t("selfUpdate.available", { version }),
      action: t("selfUpdate.view"),
    });
    if (result === "action") selfUpdate.show();
  }

  function follow(updater: Updater): void {
    useSelfUpdateStatus(updater);
    useSelfDownloadCleanup();
    watch(
      () => {
        const { offer } = selfUpdate.status.value;
        return offer ? `${offer.kind}:${offer.version}` : null;
      },
      (key) => {
        const { offer } = selfUpdate.status.value;
        if (!key || !offer || announced.has(key)) return;
        announced.add(key);
        if (askedByHand || selfUpdate.open.value) return;
        if (offer.required) selfUpdate.show();
        else void announce(offer.version);
      },
    );
    watch(updater.error, (error) => {
      if (error) console.warn("[self-update]", error);
    });
  }

  async function checkByHand(updater: Updater): Promise<void> {
    askedByHand = true;
    try {
      await updater.check();
      await nextTick();
    } finally {
      askedByHand = false;
    }
    if (selfUpdate.status.value.offer) selfUpdate.show();
  }

  /** The link in hand may have expired, so it is asked for again; the signature is proven first. */
  async function link(updater: Updater, artefactId: string): Promise<string> {
    await updater.check(true);
    const current = updater.currentUpdate.value;
    const update = current?.kind === "native" ? current : current?.nativeOffer;
    if (!update?.downloadUrl || selfArtefactId(update.versionCode ?? 0) !== artefactId)
      throw new Error(t("selfUpdate.withdrawn"));
    await verifyUpdateSignature(update, getUpdaterConfig(), getPlatform());
    return update.downloadUrl;
  }

  reportSelfUpdate({ supported: true, channel: selfUpdates.channel });
  const started = clearCookies()
    .then(() => import("@capuchoo/updater/vue"))
    .then(({ useUpdater }) => {
      const updater = useUpdater();
      scope.run(() => follow(updater));
      return updater;
    });
  provideSelfUpdate({
    check: async () => checkByHand(await started),
    restart: async () => (await started).startDownload(),
    link: async (artefactId) => link(await started, artefactId),
  });
  started
    .then((updater) => updater.init())
    .catch((error: unknown) => {
      console.error("[self-update] the updater could not start", error);
      reportSelfUpdate({ problem: { kind: "refused", detail: String(error) } });
    });
}
