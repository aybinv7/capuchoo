<template>
  <M3Card variant="filled" clickable class="bevel flex flex-col gap-3 p-4" @click="emit('open')">
    <div class="flex items-center gap-3">
      <M3Shape
        :shape="props.channel.paused ? 'square' : 'cookie6Sided'"
        class="size-10 shrink-0"
        :class="
          props.channel.paused
            ? 'bg-warning-container text-on-warning-container'
            : 'bg-surface-container-highest text-on-surface'
        "
      >
        <i-ms-pause-rounded v-if="props.channel.paused" class="size-5" />
        <i-ms-alt-route-rounded v-else class="size-5" />
      </M3Shape>
      <div class="flex min-w-0 flex-1 flex-col">
        <span class="flex items-center gap-2">
          <span class="mono type-title-medium truncate text-on-surface" dir="ltr">
            {{ props.channel.name }}
          </span>
          <EnvironmentTag :environment="props.channel.environment" />
        </span>
        <span class="type-body-small truncate text-on-surface-variant">{{ serves }}</span>
      </div>
      <i-ms-chevron-right-rounded
        class="size-5 shrink-0 text-on-surface-variant rtl:-scale-x-100"
      />
    </div>

    <AdoptionMeter
      v-if="props.channel.devices > 0"
      :on-current="props.channel.on_current"
      :devices="props.channel.devices"
    />

    <div
      v-if="props.channel.failures_24h > 0"
      class="type-label-medium flex items-center gap-2 rounded-md bg-rec-container px-3 py-2 text-on-rec-container"
    >
      <i-ms-error-outline-rounded class="size-4 shrink-0" />
      {{
        t("channels.failures", { count: props.channel.failures_24h }, props.channel.failures_24h)
      }}
    </div>
  </M3Card>
</template>

<script setup lang="ts">
import type { Channel } from "@/domains/catalog/catalog.repository";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import AdoptionMeter from "./AdoptionMeter.vue";

/**
 * A channel in the list: its name and environment, what it serves, how far adoption has got and
 * whether anything failed today. A paused channel changes shape and tone, not just a label, so it
 * reads from across the room.
 */
const props = defineProps<{
  channel: Channel;
  nativeVersion: string | null;
  bundleVersion: string | null;
}>();
const emit = defineEmits<{ open: [] }>();
const { t } = useI18n();

const serves = computed(() => {
  if (props.channel.paused) return t("channels.paused");
  const parts = [props.nativeVersion, props.bundleVersion].filter((v): v is string => !!v);
  return parts.length > 0 ? parts.join(" · ") : t("channels.servesNothing");
});
</script>
