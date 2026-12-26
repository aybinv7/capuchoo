import { computed, toValue, type MaybeRefOrGetter } from "vue";
import { useServedArtefacts } from "../../queries/useChannelQueries";
import type { Channel, ReleaseCatalog } from "../../types/release";
import { servedIds } from "../lib/eligibility";

/**
 * The artefact ids a channel has served itself, which a rollback to another flavour's build needs.
 * An app whose channels serve their own flavour only needs nothing, so nothing is fetched for it.
 */
export function useOwnServed(
  channel: MaybeRefOrGetter<Channel | null | undefined>,
  catalog: MaybeRefOrGetter<ReleaseCatalog>,
) {
  const channelId = computed(() =>
    toValue(catalog).shared_builds_from === null ? null : (toValue(channel)?.id ?? null),
  );
  const served = useServedArtefacts(channelId);

  return {
    served: computed(() =>
      servedIds(
        toValue(channel),
        (served.data.value ?? []).map((id) => ({ to_id: id })),
      ),
    ),
    pending: computed(() => Boolean(channelId.value) && served.isPending.value),
  };
}
