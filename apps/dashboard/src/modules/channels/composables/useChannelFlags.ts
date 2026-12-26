import { ref, toValue, type MaybeRefOrGetter } from "vue";
import { toast } from "vue-sonner";
import { errorMessage, errorTitle } from "@/shared/api/errors";
import type { Channel } from "@/shared/types/release";
import { asksFirst, type FlagDescriptor } from "../lib/channel-flags";
import { useChannelMutations } from "./useChannelMutations";

export interface FlagChange {
  flag: FlagDescriptor;
  value: boolean;
}

/** A channel's switches: saved one at a time, said when saved, and confirmed on production. */
export function useChannelFlags(channel: MaybeRefOrGetter<Channel>) {
  const { update } = useChannelMutations(() => toValue(channel).app_id);
  /** The change waiting for a yes. */
  const asked = ref<FlagChange | null>(null);

  function save(change: FlagChange) {
    const { id, name } = toValue(channel);
    update.mutate(
      { channelId: id, patch: { [change.flag.key]: change.value } },
      {
        onSuccess: () => {
          asked.value = null;
          toast.success(
            `Saved: ${change.flag.label} is ${change.value ? "on" : "off"} for ${name}`,
          );
        },
        onError: (error) => {
          if (asked.value) return;
          toast.error(errorTitle(error), { description: errorMessage(error) });
        },
      },
    );
  }

  function change(flag: FlagDescriptor, value: boolean) {
    if (update.isPending.value) return;
    update.reset();
    if (asksFirst(toValue(channel))) asked.value = { flag, value };
    else save({ flag, value });
  }

  return {
    asked,
    change,
    confirm: () => {
      if (asked.value) save(asked.value);
    },
    pending: update.isPending,
    error: update.error,
  };
}
