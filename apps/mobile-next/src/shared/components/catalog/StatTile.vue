<template>
  <button
    v-if="props.clickable"
    v-ripple
    type="button"
    class="stat-tile m3-state press-over bevel flex w-full min-w-0 flex-col items-stretch gap-1 rounded-lg p-3 text-start"
    :class="TONES[props.tone]"
    @click="emit('open')"
  >
    <span class="flex min-w-0 items-center gap-1">
      <span class="type-label-medium min-w-0 flex-1 truncate opacity-80">{{ props.label }}</span>
      <i-ms-chevron-right-rounded class="size-4 shrink-0 opacity-70 rtl:-scale-x-100" />
    </span>
    <span class="mono type-headline-small truncate" dir="ltr">{{ props.value }}</span>
    <span v-if="props.hint" class="type-label-small truncate opacity-70">{{ props.hint }}</span>
  </button>
  <div v-else class="bevel flex min-w-0 flex-col gap-1 rounded-lg p-3" :class="TONES[props.tone]">
    <span class="type-label-medium truncate opacity-80">{{ props.label }}</span>
    <span class="mono type-headline-small truncate" dir="ltr">{{ props.value }}</span>
    <span v-if="props.hint" class="type-label-small truncate opacity-70">{{ props.hint }}</span>
  </div>
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";

/**
 * One number with its label. The tone is a signal only when the number means something is wrong; a
 * chevron, only on a tile that opens the rows it counts.
 */
const props = withDefaults(
  defineProps<{
    label: string;
    value: string;
    hint?: string;
    tone?: "neutral" | "warning" | "rec" | "success";
    clickable?: boolean;
  }>(),
  { tone: "neutral", clickable: false },
);
const emit = defineEmits<{ open: [] }>();

const TONES = {
  neutral: "bg-surface-container text-on-surface",
  warning: "bg-warning-container text-on-warning-container",
  rec: "bg-rec-container text-on-rec-container",
  success: "bg-success-container text-on-success-container",
} as const;
</script>

<style scoped>
.stat-tile {
  border: 0;
  font: inherit;
  cursor: pointer;
}
</style>
