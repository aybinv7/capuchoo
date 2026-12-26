<template>
  <ol class="m-0 flex list-none flex-col p-0">
    <li v-for="(entry, index) in props.steps" :key="entry.step" class="run-step flex gap-3">
      <span class="flex flex-col items-center">
        <RunStatusBadge :status="entry.status" />
        <span
          v-if="index < props.steps.length - 1"
          class="w-0.5 flex-1 rounded-full bg-outline-variant"
          aria-hidden="true"
        />
      </span>
      <span class="flex min-w-0 flex-1 flex-col gap-0.5 pb-3">
        <span class="flex items-baseline gap-2">
          <span class="mono type-label-large min-w-0 flex-1 truncate text-on-surface" dir="ltr">
            {{ entry.step }}
          </span>
          <time class="type-label-small text-on-surface-variant" :datetime="entry.started_at">
            {{ formatTime(entry.started_at) }}
          </time>
        </span>
        <span
          v-if="entry.message"
          class="type-body-small break-words"
          :class="entry.status === 'failed' ? 'text-rec' : 'text-on-surface-variant'"
        >
          {{ entry.message }}
        </span>
      </span>
    </li>
  </ol>
</template>

<script setup lang="ts">
import type { DeployStep } from "@capuchoo/core";
import RunStatusBadge from "./RunStatusBadge.vue";

/** The steps of a CLI deploy as a timeline, one row each: how it stands and what it said. */
const props = defineProps<{ steps: readonly DeployStep[] }>();
const { locale } = useI18n();

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleTimeString(locale.value, {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
}
</script>
