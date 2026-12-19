<template>
  <figure class="m-0 flex flex-col gap-3">
    <div
      class="fleet-adoption__bar flex h-3 overflow-hidden rounded-full"
      role="img"
      :aria-label="summary"
    >
      <span
        v-for="(slice, index) in props.slices"
        :key="slice.version ?? 'other'"
        class="fleet-adoption__slice h-full"
        :class="INKS[slice.version === null ? INKS.length - 1 : index]"
        :style="{ flexGrow: slice.share }"
      />
    </div>
    <ul class="m-0 flex list-none flex-col gap-2 p-0">
      <li
        v-for="(slice, index) in props.slices"
        :key="slice.version ?? 'other'"
        class="flex items-center gap-3"
      >
        <span
          class="size-2.5 shrink-0 rounded-full"
          :class="INKS[slice.version === null ? INKS.length - 1 : index]"
          aria-hidden="true"
        />
        <span
          class="type-body-medium min-w-0 flex-1 truncate text-on-surface"
          :class="{ mono: slice.version !== null }"
          dir="auto"
        >
          {{ slice.version ?? t("overview.fleet.other") }}
          <span
            v-if="index === 0 && slice.version !== null"
            class="type-label-small text-on-surface-variant"
          >
            · {{ t("overview.fleet.most") }}
          </span>
        </span>
        <span class="mono type-label-medium text-on-surface-variant" dir="ltr">
          {{ formatCount(slice.devices, locale) }}
        </span>
        <span class="mono type-label-large w-12 text-end text-on-surface" dir="ltr">
          {{ formatPercent(slice.share, locale) }}
        </span>
      </li>
    </ul>
  </figure>
</template>

<script setup lang="ts">
import { formatCount, formatPercent } from "@/shared/utils/format/format";
import type { AdoptionSlice } from "../utils/adoption";

/**
 * Which versions the fleet runs, as one bar split by share. The palette is monochrome, so the
 * slices are steps of one ink, darkest for the largest, and every slice is named in the legend
 * beside its count - identity never rests on the shade alone.
 */
const props = defineProps<{ slices: readonly AdoptionSlice[] }>();
const { t, locale } = useI18n();

const INKS = [
  "bg-on-surface",
  "bg-on-surface-variant",
  "bg-outline",
  "bg-outline-variant",
  "bg-surface-container-highest",
] as const;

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
