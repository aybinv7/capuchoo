<template>
  <M3List v-if="props.channels.length > 0" variant="segmented" inset :label="props.label">
    <M3ListItem
      v-for="channel in props.channels"
      :key="channel.id"
      clickable
      @click="emit('open', channel.id)"
    >
      <template #leading>
        <span
          class="grid size-10 place-items-center rounded-full bg-live-container text-on-live-container"
        >
          <i-ms-alt-route-rounded class="size-5" />
        </span>
      </template>
      <template #default>
        <span class="mono type-body-large text-on-surface" dir="ltr">{{ channel.name }}</span>
      </template>
      <template #supporting>{{ t(`environments.${channel.environment ?? "none"}`) }}</template>
      <template #trailing><i-ms-chevron-right-rounded class="rtl:-scale-x-100" /></template>
    </M3ListItem>
  </M3List>
  <p v-else class="type-body-medium m-0 px-5 text-on-surface-variant">{{ props.empty }}</p>
</template>

<script setup lang="ts">
import type { Channel } from "@/domains/catalog/catalog.repository";

/** The channels serving a build now, each a way into that channel's rollout and history. */
const props = defineProps<{ channels: readonly Channel[]; label: string; empty: string }>();
const emit = defineEmits<{ open: [id: string] }>();
const { t } = useI18n();
</script>
