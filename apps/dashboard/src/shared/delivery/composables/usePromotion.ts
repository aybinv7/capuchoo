import { computed, ref, toValue, type MaybeRefOrGetter } from "vue";
import type { Channel, ReleaseCatalog } from "../../types/release";
import type { ArtefactKind, PointerPreview } from "../lib/eligibility";
import { previewPromotion, promotedArtefacts } from "../lib/promotion";

/** What a promotion moves, what the person left out of it, and the verdict on the rest. */
export function usePromotion(
  source: MaybeRefOrGetter<Channel | null>,
  target: MaybeRefOrGetter<Channel | null>,
  catalog: MaybeRefOrGetter<ReleaseCatalog>,
) {
  const leftOut = ref<ReadonlySet<ArtefactKind>>(new Set());

  const available = computed(() => {
    const from = toValue(source);
    const to = toValue(target);
    return from && to ? promotedArtefacts(from, to, toValue(catalog)) : [];
  });
  const picked = computed(() =>
    available.value.filter((artefact) => !leftOut.value.has(artefact.kind)),
  );
  const previews = computed(() => {
    const to = toValue(target);
    return to
      ? previewPromotion(to, picked.value, toValue(catalog))
      : new Map<ArtefactKind, PointerPreview>();
  });
  const accepted = computed(
    () =>
      picked.value.length > 0 &&
      [...previews.value.values()].every((preview) => preview.verdict.ok),
  );

  function toggle(kind: ArtefactKind, on: boolean) {
    const next = new Set(leftOut.value);
    if (on) next.delete(kind);
    else next.add(kind);
    leftOut.value = next;
  }

  return {
    available,
    picked,
    previews,
    accepted,
    toggle,
    reset: () => (leftOut.value = new Set()),
  };
}
