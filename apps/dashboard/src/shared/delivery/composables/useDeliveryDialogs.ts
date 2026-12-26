import { reactive } from "vue";
import type { Channel } from "../../types/release";
import { servedKind, type ArtefactKind } from "../lib/eligibility";

export type DeliveryDialog = "deliver" | "promote" | "rollback" | "pause";

export interface DeliveryDialogState {
  active: DeliveryDialog | null;
  channel: Channel | null;
  /** For a promotion, the channel whose release moves on. */
  source: Channel | null;
  artefactId: string | null;
  kind: ArtefactKind;
}

export type DeliveryDialogController = ReturnType<typeof useDeliveryDialogs>;

/** Which delivery dialog is open, for which channel. One host renders them all. */
export function useDeliveryDialogs() {
  const state = reactive<DeliveryDialogState>({
    active: null,
    channel: null,
    source: null,
    artefactId: null,
    kind: "ota",
  });

  function open(
    dialog: DeliveryDialog,
    channel: Channel,
    options: { artefactId?: string | null; kind?: ArtefactKind; source?: Channel } = {},
  ) {
    state.channel = channel;
    state.source = options.source ?? null;
    state.artefactId = options.artefactId ?? null;
    state.kind = options.kind ?? servedKind(channel);
    state.active = dialog;
  }

  function setOpen(dialog: DeliveryDialog, value: boolean) {
    if (value) state.active = dialog;
    else if (state.active === dialog) state.active = null;
  }

  return {
    state,
    deliver: (channel: Channel, artefactId?: string | null, kind?: ArtefactKind) =>
      open("deliver", channel, { artefactId, kind }),
    promote: (source: Channel, target: Channel) => open("promote", target, { source }),
    rollback: (channel: Channel, kind?: ArtefactKind) => open("rollback", channel, { kind }),
    togglePause: (channel: Channel) => open("pause", channel),
    setOpen,
  };
}
