import { Capacitor } from "@capacitor/core";
import { selfUpdates } from "@/app/selfUpdate.config";
import { findAppsByBundle } from "@/domains/accounts/accounts.repository";
import { useActiveTab } from "@/shared/composables/navigation/useActiveTab";
import { getDatabase } from "@/shared/database";
import { clearCookies } from "@/shared/native/cookies";
import { useSession } from "@/shared/session/useSession";
import { provideSelfUpdate, reportSelfUpdate } from "@/shared/updates/selfUpdate";
import { useFocusApp } from "@/shared/workspace/focusApp";
import { useSelfUpdateStatus } from "./useSelfUpdateStatus";

type Updater = ReturnType<typeof import("@capuchoo/updater/vue").useUpdater>;

/**
 * Capuchoo updating itself. A web bundle is offered as a restart; a new native version is not
 * downloaded here at all - Capuchoo already installs APKs, with its own installer and its own
 * library, so the offer opens Capuchoo's builds on whichever signed-in server ships it, the way
 * any other app is updated from this phone. A check asked for by hand shows its answer where it was
 * asked, so only one found in the background is announced. Nothing runs, and the updater is not
 * even loaded, without a configured server.
 */
export function useSelfUpdateHandler(): void {
  if (!selfUpdates.enabled || !Capacitor.isNativePlatform()) return;

  const snackbar = useSnackbar();
  const dialog = useDialog();
  const session = useSession();
  const focus = useFocusApp();
  const { open } = useActiveTab();
  const { t } = useI18n();
  const scope = effectScope();
  onScopeDispose(() => scope.stop());
  const offered = new Set<string>();
  let askedByHand = false;

  async function openOwnBuilds(): Promise<void> {
    const [own] = await findAppsByBundle(
      getDatabase().db,
      selfUpdates.bundleId,
      session.accountId.value,
    );
    if (!own) {
      void snackbar.show({ message: t("selfUpdate.notListed") });
      return;
    }
    focus({ accountId: own.account_id, organizationId: own.organization_id, appId: own.id });
    open("builds", "/builds/");
  }

  async function offerNative(version: string, required: boolean): Promise<void> {
    if (required) {
      const go = await dialog.confirm({
        headline: t("selfUpdate.requiredTitle"),
        text: t("selfUpdate.requiredText", { version }),
        confirmLabel: t("selfUpdate.openBuilds"),
        dismissLabel: t("selfUpdate.later"),
      });
      if (go) await openOwnBuilds();
      return;
    }
    const result = await snackbar.show({
      message: t("selfUpdate.native", { version }),
      action: t("selfUpdate.openBuilds"),
    });
    if (result === "action") await openOwnBuilds();
  }

  async function offerBundle(updater: Updater, version: string): Promise<void> {
    const result = await snackbar.show({
      message: t("selfUpdate.bundle", { version }),
      action: t("selfUpdate.restart"),
    });
    if (result === "action") await updater.startDownload();
  }

  function follow(updater: Updater): void {
    useSelfUpdateStatus(updater);
    watch(
      updater.currentUpdate,
      (update) => {
        if (!update) return;
        const key = `${update.kind}:${update.version}`;
        if (offered.has(key)) return;
        offered.add(key);
        if (askedByHand) return;
        if (update.kind === "native") void offerNative(update.version, update.required);
        else void offerBundle(updater, update.version);
      },
      { flush: "sync" },
    );
    watch(updater.error, (error) => {
      if (error) console.warn("[self-update]", error);
    });
  }

  async function checkByHand(updater: Updater): Promise<void> {
    askedByHand = true;
    try {
      await updater.check();
    } finally {
      askedByHand = false;
    }
  }

  async function apply(updater: Updater): Promise<void> {
    const update = updater.currentUpdate.value;
    if (!update) return;
    if (update.kind === "native") await openOwnBuilds();
    else await updater.startDownload();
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
    apply: async () => apply(await started),
  });
  started
    .then((updater) => updater.init())
    .catch((error: unknown) => {
      console.error("[self-update] the updater could not start", error);
      reportSelfUpdate({ problem: { kind: "refused", detail: String(error) } });
    });
}
