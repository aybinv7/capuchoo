<template>
  <ol class="m-0 flex list-none flex-col p-0">
    <li v-for="(event, index) in props.events" :key="event.id" class="run-step flex gap-3">
      <span class="flex flex-col items-center">
        <RunStatusBadge :status="event.status" />
        <span
          v-if="index < props.events.length - 1"
          class="w-0.5 flex-1 rounded-full bg-outline-variant"
          aria-hidden="true"
        />
      </span>
      <span class="flex min-w-0 flex-1 flex-col gap-0.5 pb-3">
        <span class="flex items-baseline gap-2">
          <span class="mono type-label-large min-w-0 flex-1 truncate text-on-surface" dir="ltr">
            {{ event.step }}
          </span>
          <time class="type-label-small text-on-surface-variant" :datetime="event.created_at">
            {{ formatTime(event.created_at) }}
          </time>
        </span>
        <span
          v-if="event.message"
          class="type-body-small break-words"
          :class="event.status === 'failed' ? 'text-rec' : 'text-on-surface-variant'"
        >
          {{ event.message }}
        </span>
      </span>
    </li>
  </ol>
</template>

<script setup lang="ts">
import type { ServerBuildEvent } from "@/shared/api/builds.types";
import RunStatusBadge from "./RunStatusBadge.vue";

/** The steps a CLI deploy reported, as a timeline: what ran, in order, and what it said. */
const props = defineProps<{ events: readonly ServerBuildEvent[] }>();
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
