<template>
  <svg
    class="brand-mark"
    :class="{ 'brand-mark--draw': props.animated }"
    viewBox="0 0 200 200"
    role="img"
    :aria-label="props.label"
    :aria-hidden="props.label ? undefined : 'true'"
    :style="{ '--brand-mark-arc': BRAND_MARK_COLOR }"
  >
    <path
      class="brand-mark__arc"
      :d="mark.arc"
      pathLength="1"
      fill="none"
      :stroke-width="mark.stroke"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <path
      class="brand-mark__arrow"
      :d="mark.arrow"
      :stroke-width="mark.arrowRounding"
      stroke-linejoin="round"
    />
    <circle class="brand-mark__dot" :cx="mark.dot.cx" :cy="mark.dot.cy" :r="mark.dot.r" />
  </svg>
</template>

<script setup lang="ts">
import { BRAND_MARK_COLOR } from "@/app/theme.config";
import { markGeometry } from "@/shared/brand/markGeometry";

/**
 * The Capuchoo mark in the app's own ink: orange arc and arrow, a dot in `currentColor` so it is
 * ink on paper and paper on ink. `animated` draws it the way an update lands - the arc sweeps,
 * the arrow pops at its end, the dot settles - once; reduced motion shows it drawn.
 */
const props = defineProps<{ label?: string; animated?: boolean }>();
const mark = markGeometry();
</script>

<style scoped>
.brand-mark__arc {
  stroke: var(--brand-mark-arc);
}
.brand-mark__arrow {
  fill: var(--brand-mark-arc);
  stroke: var(--brand-mark-arc);
  transform-origin: 121px 51px;
}
.brand-mark__dot {
  fill: currentColor;
  transform-origin: 97px 100px;
}
.brand-mark--draw .brand-mark__arc {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: brand-mark-sweep 720ms cubic-bezier(0.3, 0, 0, 1) 80ms forwards;
}
.brand-mark--draw .brand-mark__arrow {
  transform: scale(0);
  animation: brand-mark-pop 420ms cubic-bezier(0.34, 1.56, 0.64, 1) 640ms forwards;
}
.brand-mark--draw .brand-mark__dot {
  transform: scale(0);
  animation: brand-mark-pop 520ms cubic-bezier(0.34, 1.56, 0.64, 1) 200ms forwards;
}
@keyframes brand-mark-sweep {
  to {
    stroke-dashoffset: 0;
  }
}
@keyframes brand-mark-pop {
  to {
    transform: scale(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .brand-mark--draw .brand-mark__arc,
  .brand-mark--draw .brand-mark__arrow,
  .brand-mark--draw .brand-mark__dot {
    animation: none;
    stroke-dashoffset: 0;
    transform: none;
  }
}
</style>
