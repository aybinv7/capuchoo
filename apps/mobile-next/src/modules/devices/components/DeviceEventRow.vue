<template>
  <M3ListItem
    :clickable="props.clickable"
    :headline="headline"
    :multiline="!!props.event.error"
    @click="props.clickable && emit('open', props.event.device_uuid)"
  >
    <template #leading>
      <span
        class="flex size-10 items-center justify-center rounded-full"
        :class="EVENT_TONES[props.event.category] ?? EVENT_TONES.check"
      >
        <component :is="EVENT_ICONS[props.event.category] ?? EVENT_ICONS.check" class="size-5" />
      </span>
    </template>
    <template #supporting>
      <span class="flex flex-col gap-0.5">
        <span class="flex min-w-0 items-center gap-1.5">
          <span v-if="props.event.device_label" class="truncate">{{
            props.event.device_label
          }}</span>
          <span v-if="props.event.device_label" aria-hidden="true">·</span>
          <span class="mono truncate" dir="ltr">{{ props.event.action }}</span>
        </span>
        <span
          v-if="props.event.error"
          class="mono type-label-small line-clamp-2 text-rec"
          dir="ltr"
        >
          {{ props.event.error }}
        </span>
      </span>
    </template>
    <template #trailing>
      <time class="type-label-small text-on-surface-variant" :datetime="props.event.created_at">
        {{ formatRelative(props.event.created_at, locale) }}
      </time>
    </template>
  </M3ListItem>
</template>

<script setup lang="ts">
import type { DeviceEvent } from "@/domains/fleet/fleet.repository";
import { formatRelative } from "@/shared/utils/format/format";
import { EVENT_ICONS, EVENT_TONES, KNOWN_CATEGORIES } from "./eventKinds";

/**
 * One update event: what kind it was as a toned glyph, the version it moved to, the raw action
 * the plugin reported and, for a failure, its error in full.
 */
const props = defineProps<{ event: DeviceEvent; clickable?: boolean }>();
const emit = defineEmits<{ open: [deviceId: string] }>();
const { t, locale } = useI18n();

const headline = computed(() => {
  const category = KNOWN_CATEGORIES.includes(props.event.category)
    ? t(`devices.event.${props.event.category}`)
    : props.event.category;
  const version = props.event.version_to ?? props.event.version_from;
  return version ? `${category} · ${version}` : category;
});
</script>
