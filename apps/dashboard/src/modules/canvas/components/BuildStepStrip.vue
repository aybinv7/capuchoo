<script setup lang="ts">
import { deploySteps, type DeployStep } from "@capuchoo/core";
import { computed } from "vue";
import { cn } from "@/lib/utils";
import type { BuildEvent, BuildStatus } from "@/shared/types/build";

const props = withDefaults(
  defineProps<{ events: readonly BuildEvent[]; status: BuildStatus; limit?: number }>(),
  { limit: 4 },
);

const steps = computed(() =>
  deploySteps(props.events, props.status)
    .filter((step) => step.status !== "info")
    .slice(-props.limit),
);

const TONE: Record<DeployStep["status"], string> = {
  running: "bg-info animate-pulse",
  succeeded: "bg-success",
  failed: "bg-destructive",
  cancelled: "bg-muted-foreground",
  skipped: "bg-muted-foreground/40",
  info: "bg-muted-foreground/40",
};
</script>

<template>
  <ol v-if="steps.length" class="space-y-1">
    <li
      v-for="step in steps"
      :key="step.step"
      class="flex items-center gap-2 text-[11px]"
      :title="step.message ?? undefined"
    >
      <span :class="cn('size-1.5 shrink-0 rounded-full', TONE[step.status])" />
      <span class="truncate font-mono">{{ step.step }}</span>
      <span class="text-muted-foreground ml-auto shrink-0">{{ step.status }}</span>
    </li>
  </ol>
</template>
