<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex items-baseline justify-between gap-2">
      <span class="type-label-medium text-on-surface-variant">{{ t("channels.adoption") }}</span>
      <span class="mono type-label-medium text-on-surface" dir="ltr">
        {{ formatCount(props.onCurrent, locale) }} / {{ formatCount(props.devices, locale) }}
      </span>
    </div>
    <M3LinearProgress
      :value="ratio"
      :wavy="false"
      :label="t('channels.adoptionLabel', { percent })"
    />
  </div>
</template>

<script setup lang="ts">
import { formatCount, formatPercent } from "@/shared/utils/format/format";

/** How many of a channel's devices already run what it serves now. */
const props = defineProps<{ onCurrent: number; devices: number }>();
const { t, locale } = useI18n();

const ratio = computed(() =>
  props.devices > 0 ? Math.min(1, props.onCurrent / props.devices) : 0,
);
const percent = computed(() => formatPercent(props.devices > 0 ? ratio.value : null, locale.value));
</script>
