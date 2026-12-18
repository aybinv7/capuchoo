<template>
  <ol v-if="items.length > 0" class="flex flex-col gap-1.5" aria-live="polite">
    <li v-for="item in items" :key="item.id" class="flex items-start gap-2">
      <span class="mt-1.5 size-2 shrink-0 rounded-full" :class="TONES[item.tone]" />
      <span class="type-body-small flex-1 text-on-surface">{{ item.text }}</span>
      <span class="type-label-small mono text-on-surface-variant">{{ item.time }}</span>
    </li>
  </ol>
</template>

<script setup lang="ts">
import type { AssistNotice } from "@capuchoo/replay";
import { useAssistTexts } from "../composables/useAssistTexts";

const SHOWN = 6;
const TONES: Record<AssistNotice["tone"], string> = {
  info: "bg-on-surface-variant",
  warning: "bg-warning",
  danger: "bg-rec",
};

/** The latest of what happened in the session, newest first. */
const props = defineProps<{ notices: readonly AssistNotice[] }>();
const texts = useAssistTexts();
const { d } = useI18n();

const items = computed(() =>
  props.notices
    .slice(-SHOWN)
    .reverse()
    .map((notice) => ({
      id: notice.id,
      tone: notice.tone,
      text: texts.noticeText(notice),
      time: d(notice.at, { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    })),
);
</script>
