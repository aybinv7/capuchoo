<template>
  <M3List v-if="props.items.length > 0" variant="segmented" inset :label="t('replay.activity')">
    <M3ListItem
      v-for="(item, index) in props.items"
      :key="item.id"
      clickable
      :selected="index === props.current"
      :supporting="item.detail ?? undefined"
      @click="emit('seek', item.at)"
    >
      <template #leading>
        <span
          class="flex size-8 items-center justify-center rounded-full"
          :class="TONES[item.kind]"
        >
          <component :is="ICONS[item.kind]" class="size-4" />
        </span>
      </template>
      <span
        class="type-body-medium line-clamp-2 break-words text-on-surface"
        :dir="item.kind === 'step' ? undefined : 'ltr'"
      >
        {{ item.title }}
      </span>
      <template #trailing>
        <span class="mono type-label-small text-on-surface-variant" dir="ltr">{{
          formatDuration(item.at)
        }}</span>
      </template>
    </M3ListItem>
  </M3List>
  <p v-else class="type-body-medium m-0 px-6 text-on-surface-variant">{{ t("replay.quiet") }}</p>
</template>

<script setup lang="ts">
import { markRaw, type Component } from "vue";
import StepIcon from "~icons/material-symbols/touch-app-outline-rounded";
import ErrorIcon from "~icons/material-symbols/error-outline-rounded";
import WarningIcon from "~icons/material-symbols/warning-outline-rounded";
import RequestIcon from "~icons/material-symbols/cloud-off-outline-rounded";
import RouteIcon from "~icons/material-symbols/route-outline-rounded";
import { formatDuration } from "@/shared/utils/format/format";
import type { ActivityItem, ActivityKind } from "../composables/useSessionActivity";

/** The session's steps and failures; the one the playhead reached is selected, a tap seeks there. */
const props = defineProps<{ items: readonly ActivityItem[]; current: number }>();
const emit = defineEmits<{ seek: [ms: number] }>();
const { t } = useI18n();

const ICONS: Record<ActivityKind, Component> = {
  step: markRaw(StepIcon),
  error: markRaw(ErrorIcon),
  warning: markRaw(WarningIcon),
  request: markRaw(RequestIcon),
  route: markRaw(RouteIcon),
};
const TONES: Record<ActivityKind, string> = {
  step: "bg-secondary-container text-on-secondary-container",
  error: "bg-rec-container text-on-rec-container",
  warning: "bg-warning-container text-on-warning-container",
  request: "bg-rec-container text-on-rec-container",
  route: "bg-surface-container-highest text-on-surface-variant",
};
</script>
