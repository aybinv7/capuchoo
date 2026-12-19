<template>
  <div class="grid grid-cols-3 gap-2">
    <StatTile :label="t('devices.summary.checks')" :value="count(props.summary.checks)" />
    <StatTile
      :label="t('devices.summary.delivered')"
      :value="count(props.summary.delivered)"
      :tone="props.summary.delivered > 0 ? 'success' : 'neutral'"
    />
    <StatTile
      :label="t('devices.summary.failed')"
      :value="count(props.summary.failed)"
      :tone="props.summary.failed > 0 ? 'rec' : 'neutral'"
    />
  </div>
</template>

<script setup lang="ts">
import type { DeviceSummary } from "@/shared/api/fleet.types";
import StatTile from "@/shared/components/catalog/StatTile.vue";
import { formatCount } from "@/shared/utils/format/format";

/** A device's last month of updates in three numbers; only a failure is red. */
const props = defineProps<{ summary: DeviceSummary }>();
const { t, locale } = useI18n();

function count(value: number): string {
  return formatCount(value, locale.value);
}
</script>
