import type { Bundle, Channel, NativeBuild } from "@/domains/catalog/catalog.repository";
import { applyChannelPointers } from "@/domains/catalog/catalog.repository";
import { useAccess } from "@/shared/access/useAccess";
import { catalogApi } from "@/shared/api/catalog";
import type { ServerChannel } from "@/shared/api/types";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { rdb } from "@/shared/database";
import { credentialsOf } from "@/shared/session/useSession";
import { appSyncKey, syncApp } from "@/shared/sync/appSync";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

export type Artefact = { kind: "native"; row: NativeBuild } | { kind: "bundle"; row: Bundle };

export type DeliveryBlock = "role" | "prodRole" | "flavour" | "current";

/**
 * What a developer does to a channel - deliver, roll back, pause, resume - with the rules the
 * server enforces checked first, so the phone explains a refusal before sending it: the role, the
 * app's own prod role, and the invariant that a channel only ever serves one flavour.
 */
export function useDelivery() {
  const { t } = useI18n();
  const { app } = useWorkspace();
  const access = useAccess();
  const dialog = useDialog();
  const snackbar = useSnackbar();
  const haptics = useHaptics();
  const failure = useApiFailure();
  const busy = ref<string | null>(null);

  function blockFor(channel: Channel, artefact?: Artefact): DeliveryBlock | null {
    if (!access.allows("developer")) return "role";
    if (channel.environment === "prod" && app.value && !access.allows(app.value.prodRole))
      return "prodRole";
    if (artefact) {
      const flavour = artefact.row.flavour;
      if (flavour && channel.environment && flavour !== channel.environment) return "flavour";
      const current =
        artefact.kind === "native" ? channel.current_native_id : channel.current_bundle_id;
      if (current === artefact.row.id) return "current";
    }
    return null;
  }

  function label(artefact: Artefact): string {
    return artefact.kind === "native"
      ? `${artefact.row.version_name} (${artefact.row.version_code})`
      : artefact.row.version_name;
  }

  async function settle(response: ServerChannel, message: string): Promise<void> {
    const current = app.value;
    if (!current) return;
    await applyChannelPointers(rdb, current.accountId, {
      id: response.id,
      paused: response.paused ? 1 : 0,
      current_native_id: response.current_native_id ?? null,
      current_bundle_id: response.current_bundle_id ?? null,
      updated_at: response.updated_at ?? new Date().toISOString(),
    });
    haptics.confirm();
    void snackbar.show({ message });
    syncApp(appSyncKey(current.accountId, current.id)).catch(() => undefined);
  }

  async function run(key: string, action: () => Promise<void>): Promise<boolean> {
    const current = app.value;
    if (!current || busy.value) return false;
    busy.value = key;
    try {
      await action();
      return true;
    } catch (error) {
      void snackbar.show({ message: failure.describe(error) });
      return false;
    } finally {
      busy.value = null;
    }
  }

  function credentials() {
    const current = app.value;
    const found = current ? credentialsOf(current.accountId) : null;
    if (!found) throw new Error(t("api.unauthorized"));
    return found;
  }

  async function deliver(channel: Channel, artefact: Artefact, rollback = false): Promise<boolean> {
    const block = blockFor(channel, artefact);
    if (block) {
      void snackbar.show({ message: t(`delivery.blocked.${block}`, { channel: channel.name }) });
      return false;
    }
    const prod = channel.environment === "prod";
    const confirmed = await dialog.confirm({
      headline: t(rollback ? "delivery.rollback.headline" : "delivery.deliver.headline", {
        version: label(artefact),
        channel: channel.name,
      }),
      text: t(prod ? "delivery.deliver.textProd" : "delivery.deliver.text", {
        channel: channel.name,
      }),
      confirmLabel: t(rollback ? "delivery.rollback.confirm" : "delivery.deliver.confirm"),
      dismissLabel: t("delivery.cancel"),
      destructive: prod || rollback,
    });
    if (!confirmed) return false;
    return run(channel.id, async () => {
      const body =
        artefact.kind === "native"
          ? { native_id: artefact.row.id, rollback }
          : { bundle_id: artefact.row.id, rollback };
      const response = await catalogApi.point(credentials(), channel.id, body);
      await settle(
        response,
        t(rollback ? "delivery.rollback.done" : "delivery.deliver.done", {
          version: label(artefact),
          channel: channel.name,
        }),
      );
    });
  }

  async function togglePause(channel: Channel): Promise<boolean> {
    const block = blockFor(channel);
    if (block) {
      void snackbar.show({ message: t(`delivery.blocked.${block}`, { channel: channel.name }) });
      return false;
    }
    const pausing = !channel.paused;
    if (pausing) {
      const confirmed = await dialog.confirm({
        headline: t("delivery.pause.headline", { channel: channel.name }),
        text: t("delivery.pause.text"),
        confirmLabel: t("delivery.pause.confirm"),
        dismissLabel: t("delivery.cancel"),
        destructive: channel.environment === "prod",
      });
      if (!confirmed) return false;
    }
    return run(channel.id, async () => {
      const response = pausing
        ? await catalogApi.pause(credentials(), channel.id)
        : await catalogApi.resume(credentials(), channel.id);
      await settle(
        response,
        t(pausing ? "delivery.pause.done" : "delivery.resume.done", { channel: channel.name }),
      );
    });
  }

  return { busy, blockFor, deliver, togglePause };
}
