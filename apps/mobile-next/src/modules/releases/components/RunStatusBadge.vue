<template>
  <span
    class="run-status inline-flex shrink-0 items-center justify-center rounded-full"
    :class="[RUN_TONES[look.tone], props.size === 'l' ? 'size-10' : 'size-6']"
    :aria-label="t(`runs.status.${props.status}`, props.status)"
    role="img"
  >
    <component
      :is="look.icon"
      :class="[
        props.size === 'l' ? 'size-5' : 'size-4',
        { 'run-status__spin': look.spins && !reduced },
      ]"
    />
  </span>
</template>

<script setup lang="ts">
import { RUN_TONES, statusLook } from "./runStatus";

/** A status as a toned round glyph; a running one turns, unless motion is reduced. */
const props = withDefaults(defineProps<{ status: string; size?: "s" | "l" }>(), { size: "s" });
const { t } = useI18n();
const reduced = useReducedMotion();
const look = computed(() => statusLook(props.status));
</script>

<style scoped>
.run-status__spin {
  animation: run-status-spin 1.1s linear infinite;
}
@keyframes run-status-spin {
  to {
    rotate: 360deg;
  }
}
</style>
