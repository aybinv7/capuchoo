<template>
  <M3ListItem clickable multiline @click="emit('open')">
    <template #leading>
      <M3Shape :shape="look.shape" class="size-10 shrink-0" :class="look.tone">
        <i-ms-replay-rounded v-if="props.issue.status === 'regressed'" class="size-5" />
        <i-ms-check-rounded v-else-if="props.issue.status === 'resolved'" class="size-5" />
        <i-ms-bug-report-outline-rounded v-else class="size-5" />
      </M3Shape>
    </template>
    <span class="mono type-body-medium line-clamp-2 break-words text-on-surface" dir="ltr">
      {{ props.issue.message || t("errors.noMessage") }}
    </span>
    <template #supporting>
      <span class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span v-if="props.issue.status === 'regressed'" class="type-label-medium text-rec">
          {{ t("errors.status.regressed") }}
        </span>
        <span>{{ counts }}</span>
        <span>·</span>
        <span>{{ when }}</span>
      </span>
    </template>
  </M3ListItem>
</template>

<script setup lang="ts">
import type { MaterialShapeName } from "@cavulsqa/m3e";
import type { Issue } from "@/domains/insights/insights.repository";
import { formatCount, formatRelative } from "@/shared/utils/format/format";

/** One grouped error: what it says, how often, how recently, and whether it came back. */
const props = defineProps<{ issue: Issue }>();
const emit = defineEmits<{ open: [] }>();
const { t, locale } = useI18n();

const LOOKS: Record<Issue["status"], { shape: MaterialShapeName; tone: string }> = {
  open: { shape: "burst", tone: "bg-rec-container text-on-rec-container" },
  regressed: { shape: "boom", tone: "bg-rec text-on-rec" },
  resolved: { shape: "circle", tone: "bg-surface-container-highest text-on-surface-variant" },
};

const look = computed(() => LOOKS[props.issue.status]);
const counts = computed(() =>
  t(
    "errors.counts",
    {
      count: formatCount(props.issue.occurrences, locale.value),
      devices: formatCount(props.issue.devices, locale.value),
    },
    props.issue.occurrences,
  ),
);
const when = computed(() => formatRelative(props.issue.last_seen, locale.value));
</script>
