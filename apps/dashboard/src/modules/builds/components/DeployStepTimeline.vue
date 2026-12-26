<script setup lang="ts">
import type { DeployStep } from "@capuchoo/core";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/shared/lib/format";

const props = defineProps<{ steps: readonly DeployStep[]; startedAt: string | null }>();

const TONE: Record<DeployStep["status"], string> = {
  running: "bg-info",
  succeeded: "bg-success",
  failed: "bg-destructive",
  cancelled: "bg-muted-foreground",
  skipped: "bg-warning",
  info: "bg-muted-foreground/50",
};

/** `+1m 04s` from the build start, which reads better than a wall clock for a pipeline. */
function offset(at: string): string {
  if (!props.startedAt) return "";
  const seconds = Math.max(0, Math.round((Date.parse(at) - Date.parse(props.startedAt)) / 1000));
  const minutes = Math.floor(seconds / 60);
  return minutes ? `+${minutes}m ${String(seconds % 60).padStart(2, "0")}s` : `+${seconds}s`;
}
</script>

<template>
  <ol class="relative">
    <li
      v-for="entry in props.steps"
      :key="entry.step"
      class="grid grid-cols-[4.5rem_1rem_1fr] gap-x-3 pb-3 last:pb-0"
    >
      <span
        class="text-muted-foreground pt-0.5 text-right font-mono text-[11px] tabular"
        :title="formatDateTime(entry.started_at)"
        >{{ offset(entry.started_at) }}</span
      >
      <span class="relative flex justify-center">
        <span class="bg-border absolute top-4 -bottom-3 w-px" />
        <span
          :class="
            cn(
              'relative mt-1.5 size-2 rounded-full',
              TONE[entry.status],
              entry.status === 'running' && 'animate-pulse',
            )
          "
        />
      </span>
      <div class="min-w-0 text-sm">
        <div class="flex items-center gap-2">
          <span class="font-mono font-medium">{{ entry.step }}</span>
          <span class="text-muted-foreground text-xs">{{ entry.status }}</span>
        </div>
        <p
          v-if="entry.message"
          class="text-muted-foreground font-mono text-xs break-words whitespace-pre-wrap"
        >
          {{ entry.message }}
        </p>
      </div>
    </li>
  </ol>
</template>
