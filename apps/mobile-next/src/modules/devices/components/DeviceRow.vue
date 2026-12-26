<template>
  <M3ListItem clickable :headline="person ?? label" @click="emit('open', props.device.id)">
    <template #leading>
      <M3Shape
        :shape="active ? 'cookie9Sided' : 'circle'"
        class="size-10"
        :class="
          active
            ? 'bg-live-container text-on-live-container'
            : 'bg-surface-container-highest text-on-surface-variant'
        "
      >
        <i-ms-android-rounded v-if="props.device.platform === 'android'" class="size-5" />
        <i-ms-phone-android-outline-rounded
          v-else-if="props.device.platform === 'ios'"
          class="size-5"
        />
        <i-ms-language-rounded v-else class="size-5" />
      </M3Shape>
    </template>
    <template #supporting>
      <span class="flex min-w-0 items-center gap-1.5">
        <template v-if="person">
          <span class="truncate">{{ label }}</span>
          <span aria-hidden="true">·</span>
        </template>
        <span class="mono shrink-0" dir="ltr">{{
          props.device.version_name ?? t("devices.builtin")
        }}</span>
        <template v-if="props.device.channel_name">
          <span aria-hidden="true">·</span>
          <span class="truncate">{{ props.device.channel_name }}</span>
        </template>
      </span>
    </template>
    <template #trailing>
      <time class="type-label-small text-on-surface-variant" :datetime="props.device.last_seen_at">
        {{ formatRelative(props.device.last_seen_at, locale) }}
      </time>
    </template>
  </M3ListItem>
</template>

<script setup lang="ts">
import { deviceLabel } from "@/domains/fleet/fleet.mappers";
import type { Device } from "@/domains/fleet/fleet.repository";
import { ownerLabel } from "@/shared/utils/device/deviceOwner";
import { formatRelative } from "@/shared/utils/format/format";

const ACTIVE_MS = 86_400_000;

/**
 * A device by who is on it, else by the name a person knows it by; then the phone, what it runs
 * and when it was last heard from.
 */
const props = defineProps<{ device: Device; now: number }>();
const emit = defineEmits<{ open: [deviceId: string] }>();
const { t, locale } = useI18n();

const label = computed(() => deviceLabel(props.device));
const person = computed(() => ownerLabel(props.device.attributes));
const active = computed(() => props.now - Date.parse(props.device.last_seen_at) < ACTIVE_MS);
</script>
