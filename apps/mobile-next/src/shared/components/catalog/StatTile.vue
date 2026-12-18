<template>
  <div class="bevel flex min-w-0 flex-col gap-1 rounded-lg p-3" :class="TONES[props.tone]">
    <span class="type-label-medium truncate opacity-80">{{ props.label }}</span>
    <span class="mono type-headline-small truncate" dir="ltr">{{ props.value }}</span>
    <span v-if="props.hint" class="type-label-small truncate opacity-70">{{ props.hint }}</span>
  </div>
</template>

<script setup lang="ts">
/** One number with its label. The tone is a signal only when the number means something is wrong. */
const props = withDefaults(
  defineProps<{
    label: string;
    value: string;
    hint?: string;
    tone?: "neutral" | "warning" | "rec" | "success";
  }>(),
  { tone: "neutral" },
);

const TONES = {
  neutral: "bg-surface-container text-on-surface",
  warning: "bg-warning-container text-on-warning-container",
  rec: "bg-rec-container text-on-rec-container",
  success: "bg-success-container text-on-success-container",
} as const;
</script>
