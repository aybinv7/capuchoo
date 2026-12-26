<template>
  <figure class="m-0 flex flex-col gap-2">
    <div
      class="fleet-adoption__bar flex h-3 overflow-hidden rounded-full"
      role="img"
      :aria-label="summary"
    >
      <span
        v-for="(slice, index) in props.slices"
        :key="slice.version ?? 'other'"
        class="fleet-adoption__slice h-full"
        :class="inkOf(slice, index)"
        :style="{ flexGrow: slice.share }"
      />
    </div>
    <ul class="-mx-2 my-0 flex list-none flex-col p-0">
      <AdoptionRow
        v-for="(slice, index) in props.slices"
        :key="slice.version ?? 'other'"
        :slice="slice"
        :ink="inkOf(slice, index)"
        :leading="index === 0 && slice.version !== null"
        @open="emit('open', $event)"
      />
    </ul>
  </figure>
</template>

<script setup lang="ts">
import { formatPercent } from "@/shared/utils/format/format";
import type { AdoptionSlice } from "../utils/adoption";
import AdoptionRow from "./AdoptionRow.vue";

/**
 * Which versions the fleet runs, as one bar split by share. The palette is monochrome, so the
 * slices are steps of one ink, darkest for the largest, and every slice is named in the legend
 * beside its count - identity never rests on the shade alone. A version in the legend opens the
 * devices that run it.
 */
const props = defineProps<{ slices: readonly AdoptionSlice[] }>();
const emit = defineEmits<{ open: [version: string] }>();
const { t, locale } = useI18n();

const INKS = [
  "bg-on-surface",
  "bg-on-surface-variant",
  "bg-outline",
  "bg-outline-variant",
  "bg-surface-container-highest",
] as const;

function inkOf(slice: AdoptionSlice, index: number): string {
  const last = INKS.length - 1;
  return INKS[slice.version === null ? last : Math.min(index, last)] ?? INKS[last];
}

const summary = computed(() =>
  props.slices
    .map(
      (slice) =>
        `${slice.version ?? t("overview.fleet.other")} ${formatPercent(slice.share, locale.value)}`,
    )
    .join(", "),
);
</script>

<style scoped>
.fleet-adoption__bar {
  gap: 2px;
  background: var(--md-sys-color-surface-container);
}
.fleet-adoption__slice {
  min-width: 4px;
  flex-basis: 0;
}
</style>
