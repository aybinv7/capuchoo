<template>
  <M3List variant="segmented" inset :label="t('overview.fleet.channels')">
    <M3ListItem
      v-for="channel in props.channels"
      :key="channel.id"
      :clickable="props.openable"
      :headline="channel.name"
      @click="props.openable && emit('open', channel.id)"
    >
      <template #leading>
        <M3Shape
          :shape="channel.paused ? 'square' : 'cookie9Sided'"
          class="size-10"
          :class="
            channel.paused
              ? 'bg-warning-container text-on-warning-container'
              : behind(channel) > 0
                ? 'bg-mark-container text-on-mark-container'
                : 'bg-live-container text-on-live-container'
          "
        >
          <i-ms-pause-rounded v-if="channel.paused" class="size-5" />
          <i-ms-alt-route-rounded v-else class="size-5" />
        </M3Shape>
      </template>
      <template #supporting>
        <span class="flex flex-col gap-1.5 pt-0.5">
          <span class="flex items-center gap-2">
            <EnvironmentTag :environment="channel.environment" />
            <span class="type-label-medium truncate">{{ supporting(channel) }}</span>
          </span>
          <M3LinearProgress
            v-if="channel.devices > 0"
            :value="channel.on_current / channel.devices"
            :wavy="false"
            :label="t('overview.fleet.onCurrentOf', { name: channel.name })"
          />
        </span>
      </template>
      <template v-if="channel.failures_24h > 0" #trailing>
        <span class="mono type-label-medium text-rec" dir="ltr">
          {{ t("overview.fleet.failures", { count: channel.failures_24h }, channel.failures_24h) }}
        </span>
      </template>
    </M3ListItem>
  </M3List>
</template>

<script setup lang="ts">
import type { Channel } from "@/domains/catalog/catalog.repository";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import { formatCount } from "@/shared/utils/format/format";

/**
 * Every channel with how much of its fleet runs what it serves now. A channel with devices behind
 * is marked to look at; a paused one warns; failures of the last day are the only red.
 */
const props = defineProps<{ channels: readonly Channel[]; openable: boolean }>();
const emit = defineEmits<{ open: [channelId: string] }>();
const { t, locale } = useI18n();

function behind(channel: Channel): number {
  return Math.max(0, channel.devices - channel.on_current);
}

function supporting(channel: Channel): string {
  if (channel.devices === 0) return t("overview.fleet.noDevices");
  return t("overview.fleet.onCurrent", {
    current: formatCount(channel.on_current, locale.value),
    devices: formatCount(channel.devices, locale.value),
  });
}
</script>
