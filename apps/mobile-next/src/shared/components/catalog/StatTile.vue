<template>
  <component
    :is="props.clickable ? 'button' : 'div'"
    v-ripple="props.clickable"
    :type="props.clickable ? 'button' : undefined"
    class="stat-tile bevel flex w-full min-w-0 flex-col items-stretch gap-1 rounded-lg p-3 text-start"
    :class="[TONES[props.tone], { 'm3-state press-over cursor-pointer': props.clickable }]"
    @click="props.clickable && emit('open')"
  >
    <span class="type-label-medium truncate opacity-80">{{ props.label }}</span>
    <span class="mono type-headline-small truncate" dir="ltr">{{ props.value }}</span>
    <span v-if="props.hint" class="type-label-small truncate opacity-70">{{ props.hint }}</span>
  </component>
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";

/**
 * One number with its label. The tone is a signal only when the number means something is wrong. A
 * tile that opens the rows it counts is a button.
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
}
</style>
