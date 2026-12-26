import type { Channel, ServedChannel } from "@/domains/catalog/catalog.repository";
import type { DeliverBlock } from "@/shared/access/deliverBlock";
import { catalogApi } from "@/shared/api/catalog";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { artefactLabel, type Artefact } from "../utils/artefact";
import { pointBlock, type PointBlock } from "../utils/pointRule";
import { reachNotes } from "../utils/reach";
import { useChannelAccess } from "./useChannelAccess";
import { useChannelChange, type ChannelChange } from "./useChannelChange";

export type DeliveryBlock = DeliverBlock | PointBlock;

/**
 * What a developer does to a channel - deliver, roll back, pause, resume - with the rules the
 * server enforces checked first, so the phone explains a refusal before sending it: the role, the
 * app's own prod role, and which builds a channel may serve.
 */
export function useDelivery() {
  const { t } = useI18n();
  const { app } = useWorkspace();
  const access = useChannelAccess();
  const dialog = useDialog();
  const snackbar = useSnackbar();
  const change = useChannelChange();

  function blockForArtefact(
    served: ServedChannel,
    artefact: Artefact,
    rollback = false,
  ): DeliveryBlock | null {
    return (
      access.blockFor(served.channel) ??
      pointBlock({
        served,
        artefact,
        sharedBuildsFrom: app.value?.sharedBuildsFrom ?? null,
        rollback,
      })
    );
  }

  function refuse(block: DeliveryBlock, channel: Channel): false {
    void snackbar.show({ message: t(`delivery.blocked.${block}`, { channel: channel.name }) });
    return false;
  }

  async function run(request: ChannelChange, done: string): Promise<boolean> {
    const outcome = await change.run(request);
    const message = outcome.done ? done : outcome.problem;
    if (message) void snackbar.show({ message });
    return outcome.done;
  }

  async function deliver(
    served: ServedChannel,
    artefact: Artefact,
    rollback = false,
  ): Promise<boolean> {
    const { channel } = served;
    const block = blockForArtefact(served, artefact, rollback);
    if (block) return refuse(block, channel);
    const names = { version: artefactLabel(artefact), channel: channel.name };
    const move = rollback ? "rollback" : "deliver";
    const confirmed = await dialog.confirm({
      headline: t(`delivery.${move}.headline`, names),
      text: reachNotes({ channel, kind: artefact.kind, rollback })
        .map((note) => t(note, names))
        .join(" "),
      confirmLabel: t(`delivery.${move}.confirm`),
      dismissLabel: t("delivery.cancel"),
      destructive: channel.environment === "prod" || rollback,
    });
    if (!confirmed) return false;
    const body =
      artefact.kind === "native"
        ? { native_id: artefact.row.id, rollback }
        : { bundle_id: artefact.row.id, rollback };
    return run(
      {
        channelId: channel.id,
        send: (credentials) => catalogApi.point(credentials, channel.id, body),
      },
      t(`delivery.${move}.done`, names),
    );
  }

  async function togglePause(channel: Channel): Promise<boolean> {
    const block = access.blockFor(channel);
    if (block) return refuse(block, channel);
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
    return run(
      {
        channelId: channel.id,
        send: (credentials) =>
          pausing
            ? catalogApi.pause(credentials, channel.id)
            : catalogApi.resume(credentials, channel.id),
      },
      t(pausing ? "delivery.pause.done" : "delivery.resume.done", { channel: channel.name }),
    );
  }

  return {
    busy: change.busy,
    blockFor: access.blockFor,
    blockForArtefact,
    deliver,
    togglePause,
  };
}
