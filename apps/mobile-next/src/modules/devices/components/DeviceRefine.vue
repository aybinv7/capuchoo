<template>
  <div class="refine flex gap-2 overflow-x-auto px-4" data-no-drawer-swipe>
    <FilterMenuChip
      :label="t('devices.refine.seen')"
      :any-label="t('devices.refine.anyTime')"
      :options="periods"
      :value="period"
      :selected-label="labelOf(periods, period)"
      @choose="emit('update', { ...props.refine, activeDays: $event ? Number($event) : null })"
    />
    <FilterMenuChip
      :label="t('devices.refine.version')"
      :any-label="t('devices.refine.anyVersion')"
      :options="versions"
      :value="props.refine.version"
      :selected-label="labelOf(versions, props.refine.version)"
      @choose="emit('update', { ...props.refine, version: $event })"
    />
    <FilterMenuChip
      :label="t('devices.refine.channel')"
      :any-label="t('devices.refine.anyChannel')"
      :options="channels"
      :value="props.refine.channelId"
      :selected-label="labelOf(channels, props.refine.channelId)"
      @choose="emit('update', { ...props.refine, channelId: $event })"
    />
  </div>
</template>

<script setup lang="ts">
import FilterMenuChip, { type FilterOption } from "@/shared/components/filters/FilterMenuChip.vue";
import { useDeviceChoices } from "../composables/useDeviceChoices";
import type { DeviceRefineState } from "../types";

const PERIODS = [1, 7, 30] as const;

/** When a device was last heard from, what it runs and its channel, side by side under the search. */
const props = defineProps<{ refine: DeviceRefineState }>();
const emit = defineEmits<{ update: [refine: DeviceRefineState] }>();
const { t } = useI18n();
const choices = useDeviceChoices();

const periodLabel = (days: number) =>
  days === 1 ? t("devices.refine.today") : t("devices.refine.days", { days });
const period = computed(() =>
  props.refine.activeDays === null ? null : String(props.refine.activeDays),
);
const periods = computed<FilterOption[]>(() => {
  const days = new Set<number>(PERIODS);
  if (props.refine.activeDays !== null) days.add(props.refine.activeDays);
  return [...days]
    .sort((a, b) => a - b)
    .map((value) => ({ value: String(value), label: periodLabel(value) }));
});
const versionLabel = (version: string) =>
  version === "builtin" ? t("devices.builtin") : `v${version}`;
const versions = computed<FilterOption[]>(() => {
  const options = choices.versions.value.map(({ version, count }) => ({
    value: version,
    label: versionLabel(version),
    count,
  }));
  const chosen = props.refine.version;
  return chosen && !options.some((option) => option.value === chosen)
    ? [{ value: chosen, label: versionLabel(chosen) }, ...options]
    : options;
});
const channels = computed<FilterOption[]>(() =>
  choices.channels.value.map(({ id, name, count }) => ({ value: id, label: name, count })),
);

function labelOf(options: FilterOption[], value: string | null): string | null {
  if (!value) return null;
  return options.find((option) => option.value === value)?.label ?? value;
}
</script>

<style scoped>
.refine {
  scrollbar-width: none;
}
</style>
