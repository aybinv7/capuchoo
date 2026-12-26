<template>
  <div class="flex flex-col gap-2">
    <M3LinearProgress
      :value="props.ratio ?? undefined"
      :wavy="!props.paused"
      :label="t('downloads.progress', { percent })"
    />
    <div class="type-label-large flex justify-between gap-4 text-on-surface-variant">
      <span class="truncate">{{ amount }}</span>
      <span class="mono shrink-0 text-on-surface" dir="ltr">{{ percent }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatBytes, formatPercent } from "@/shared/utils/format/format";

/** How far an update has come: the bar, the bytes when they are known, and the percentage. */
const props = defineProps<{
  ratio: number | null;
  bytes: number | null;
  size: number;
  paused: boolean;
}>();
const { t, locale } = useI18n();

const percent = computed(() => formatPercent(props.ratio, locale.value));
const amount = computed(() => {
  if (props.bytes === null) return t("selfUpdate.applying");
  const bytes = formatBytes(props.bytes, locale.value);
  if (props.size <= 0) return bytes;
  const of = t("downloads.progressBytes", { bytes, size: formatBytes(props.size, locale.value) });
  return props.paused ? `${t("downloads.status.paused")} · ${of}` : of;
});
</script>
