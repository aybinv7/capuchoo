<template>
  <div class="refine flex gap-2 overflow-x-auto px-4 pb-2" data-no-drawer-swipe>
    <FilterMenuChip
      :label="t('sessions.refine.device')"
      :any-label="t('sessions.refine.anyDevice')"
      :options="devices"
      :value="props.refine.deviceUuid"
      :selected-label="labelOf(devices, props.refine.deviceUuid)"
      @choose="emit('update', { ...props.refine, deviceUuid: $event })"
    />
    <FilterMenuChip
      :label="t('sessions.refine.version')"
      :any-label="t('sessions.refine.anyVersion')"
      :options="versions"
      :value="props.refine.version"
      :selected-label="labelOf(versions, props.refine.version)"
      @choose="emit('update', { ...props.refine, version: $event })"
    />
    <FilterMenuChip
      :label="t('sessions.refine.channel')"
      :any-label="t('sessions.refine.anyChannel')"
      :options="channels"
      :value="props.refine.channel"
      :selected-label="labelOf(channels, props.refine.channel)"
      @choose="emit('update', { ...props.refine, channel: $event })"
    />
  </div>
</template>

<script setup lang="ts">
import type { RecordingFacets } from "@/domains/insights/insights.repository";
import FilterMenuChip, { type FilterOption } from "@/shared/components/filters/FilterMenuChip.vue";
import { ownedDeviceLabel, ownerLabel } from "@/shared/utils/device/deviceOwner";
import { recordedDeviceLabel } from "@/shared/utils/device/recordedDevice";

export interface SessionRefineState {
  deviceUuid: string | null;
  version: string | null;
  channel: string | null;
}

/** Device, build and channel, side by side under the kind tabs; each narrows what is stored. */
const props = defineProps<{ facets: RecordingFacets; refine: SessionRefineState }>();
const emit = defineEmits<{ update: [refine: SessionRefineState] }>();
const { t } = useI18n();

const devices = computed<FilterOption[]>(() =>
  props.facets.devices.map((row) => ({
    value: row.uuid,
    label: ownedDeviceLabel(
      ownerLabel(row.attributes),
      row.label ?? recordedDeviceLabel(row.device, row.deviceId.slice(0, 8)),
    ),
    count: row.sessions,
  })),
);
const versions = computed<FilterOption[]>(() =>
  props.facets.versions.map((row) => ({
    value: row.value,
    label: `v${row.value}`,
    count: row.sessions,
  })),
);
const channels = computed<FilterOption[]>(() =>
  props.facets.channels.map((row) => ({ value: row.value, label: row.value, count: row.sessions })),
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
