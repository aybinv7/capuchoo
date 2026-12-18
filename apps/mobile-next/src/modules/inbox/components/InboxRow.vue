<template>
  <M3ListItem
    clickable
    multiline
    :headline="props.title"
    :supporting="props.body"
    :class="{ 'inbox-row--unread': props.item.unread }"
    @click="emit('open')"
  >
    <template #leading>
      <M3Shape :shape="look.shape" class="size-10 shrink-0" :class="look.tone">
        <component :is="look.icon" class="size-5" />
      </M3Shape>
    </template>
    <template #trailing>
      <span class="flex flex-col items-end gap-1.5">
        <span class="type-label-small whitespace-nowrap text-on-surface-variant">{{ when }}</span>
        <span
          v-if="props.item.unread"
          class="size-2 rounded-full bg-primary"
          role="img"
          :aria-label="t('inbox.unread')"
        />
      </span>
    </template>
  </M3ListItem>
</template>

<script setup lang="ts">
import type { MaterialShapeName } from "@cavulsqa/m3e";
import { markRaw, type Component } from "vue";
import BuildIcon from "~icons/material-symbols/deployed-code-outline-rounded";
import DeliveryIcon from "~icons/material-symbols/rocket-launch-outline-rounded";
import PauseIcon from "~icons/material-symbols/pause-circle-outline-rounded";
import ResumeIcon from "~icons/material-symbols/play-circle-outline-rounded";
import RollbackIcon from "~icons/material-symbols/history-rounded";
import OtherIcon from "~icons/material-symbols/notifications-outline-rounded";
import { formatRelative } from "@/shared/utils/format/format";
import type { InboxItem } from "../composables/useInbox";

interface Look {
  icon: Component;
  shape: MaterialShapeName;
  tone: string;
}

const LOOKS: Record<string, Look> = {
  build: {
    icon: markRaw(BuildIcon),
    shape: "cookie4Sided",
    tone: "bg-secondary-container text-on-secondary-container",
  },
  delivery: {
    icon: markRaw(DeliveryIcon),
    shape: "sunny",
    tone: "bg-success-container text-on-success-container",
  },
  rollback: {
    icon: markRaw(RollbackIcon),
    shape: "pill",
    tone: "bg-warning-container text-on-warning-container",
  },
  paused: {
    icon: markRaw(PauseIcon),
    shape: "square",
    tone: "bg-rec-container text-on-rec-container",
  },
  resumed: {
    icon: markRaw(ResumeIcon),
    shape: "circle",
    tone: "bg-tertiary-container text-on-tertiary-container",
  },
};
const FALLBACK: Look = {
  icon: markRaw(OtherIcon),
  shape: "circle",
  tone: "bg-surface-container-highest text-on-surface-variant",
};

/** One notification: what happened, when, and whether it has been seen. */
const props = defineProps<{ item: InboxItem; title: string; body: string }>();
const emit = defineEmits<{ open: [] }>();
const { t, locale } = useI18n();

const look = computed(() => LOOKS[props.item.entry.kind] ?? FALLBACK);
const when = computed(() => formatRelative(props.item.entry.created_at, locale.value));
</script>

<style scoped>
.inbox-row--unread :deep(.m3-list-item__headline) {
  font-weight: 600;
}
</style>
