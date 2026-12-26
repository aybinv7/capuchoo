import { computed, toValue, type MaybeRefOrGetter } from "vue";
import { useAppPermissions } from "../../composables/useAppPermissions";
import type { Gate } from "../../lib/gate";
import type { Channel, ReleaseCatalog } from "../../types/release";
import { channelTargets } from "../lib/promotion";

export interface ChannelPromotion {
  target: Channel;
  gate: Gate;
}

/** Where what a channel serves may go next, and whether this person may send it there. */
export function useChannelPromotions(
  source: MaybeRefOrGetter<Channel>,
  catalog: MaybeRefOrGetter<ReleaseCatalog>,
) {
  const permissions = useAppPermissions();
  return computed<ChannelPromotion[]>(() =>
    channelTargets(toValue(source), toValue(catalog)).map((target) => ({
      target,
      gate: permissions.deliver(target.environment),
    })),
  );
}
