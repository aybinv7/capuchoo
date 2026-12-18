<template>
  <M3TimelineItem
    :title="headline"
    :time="time"
    :supporting="props.event.reason ?? undefined"
    :state="props.latest ? 'current' : 'done'"
    :state-label="props.latest ? t('channels.history.latest') : undefined"
  >
    <template v-if="props.latest" #icon><component :is="ICONS[tone]" /></template>
  </M3TimelineItem>
</template>

<script setup lang="ts">
import { markRaw } from "vue";
import type { ChannelEvent } from "@/domains/catalog/catalog.repository";
import { formatRelative } from "@/shared/utils/format/format";
import DeliverIcon from "~icons/material-symbols/arrow-upward-rounded";
import RollbackIcon from "~icons/material-symbols/undo-rounded";
import PauseIcon from "~icons/material-symbols/pause-rounded";
import ResumeIcon from "~icons/material-symbols/play-arrow-rounded";
import ClearIcon from "~icons/material-symbols/close-rounded";

/** One move in a channel's history: what changed, when and by whom, and why if it was given. */
const props = defineProps<{ event: ChannelEvent; latest: boolean }>();
const { t, locale } = useI18n();

type Tone = "deliver" | "rollback" | "pause" | "resume" | "clear";

const tone = computed<Tone>(() => {
  const action = props.event.action;
  if (action.startsWith("rollback")) return "rollback";
  if (action.startsWith("clear")) return "clear";
  if (action === "pause") return "pause";
  if (action === "resume") return "resume";
  return "deliver";
});

const headline = computed(() => {
  const kind = props.event.action.endsWith("_native") ? "native" : "bundle";
  const version = props.event.to_version ?? "";
  switch (tone.value) {
    case "deliver":
      return t(`channels.history.deliver.${kind}`, { version });
    case "rollback":
      return t(`channels.history.rollback.${kind}`, { version });
    case "clear":
      return t(`channels.history.clear.${kind}`);
    default:
      return t(`channels.history.${tone.value}`);
  }
});

const time = computed(() => {
  const when = formatRelative(props.event.created_at, locale.value);
  return props.event.actor_email ? `${when} · ${props.event.actor_email}` : when;
});

const ICONS = {
  deliver: markRaw(DeliverIcon),
  rollback: markRaw(RollbackIcon),
  pause: markRaw(PauseIcon),
  resume: markRaw(ResumeIcon),
  clear: markRaw(ClearIcon),
};
</script>
