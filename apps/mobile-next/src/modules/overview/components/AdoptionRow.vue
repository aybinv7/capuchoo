<template>
  <li>
    <component
      :is="opens ? 'button' : 'div'"
      v-ripple="opens"
      :type="opens ? 'button' : undefined"
      class="adoption-row flex w-full items-center gap-3 rounded-lg px-2 text-start text-on-surface"
      :class="{ 'm3-state cursor-pointer': opens }"
      @click="props.slice.version !== null && emit('open', props.slice.version)"
    >
      <span class="size-2.5 shrink-0 rounded-full" :class="props.ink" aria-hidden="true" />
      <span
        class="type-body-medium min-w-0 flex-1 truncate"
        :class="{ mono: props.slice.version !== null }"
        dir="auto"
      >
        {{ props.slice.version ?? t("overview.fleet.other") }}
        <span v-if="props.leading" class="type-label-small text-on-surface-variant">
          · {{ t("overview.fleet.most") }}
        </span>
      </span>
      <span class="mono type-label-medium text-on-surface-variant" dir="ltr">
        {{ formatCount(props.slice.devices, locale) }}
      </span>
      <span class="mono type-label-large w-12 text-end" dir="ltr">
        {{ formatPercent(props.slice.share, locale) }}
      </span>
      <i-ms-chevron-right-rounded
        class="size-4 shrink-0 text-on-surface-variant rtl:-scale-x-100"
        :class="{ invisible: !opens }"
      />
    </component>
  </li>
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";
import { formatCount, formatPercent } from "@/shared/utils/format/format";
import type { AdoptionSlice } from "../utils/adoption";

/**
 * One slice of the fleet by name, count and share. A version opens the devices that run it; the
 * slice that gathers the older ones is not one version, so it opens nothing.
 */
const props = defineProps<{ slice: AdoptionSlice; ink: string; leading: boolean }>();
const emit = defineEmits<{ open: [version: string] }>();
const { t, locale } = useI18n();
const opens = computed(() => props.slice.version !== null);
</script>

<style scoped>
.adoption-row {
  border: 0;
  min-height: 44px;
  background: none;
  font: inherit;
}
</style>
