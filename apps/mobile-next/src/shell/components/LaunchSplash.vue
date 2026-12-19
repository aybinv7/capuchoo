<template>
  <div
    v-if="props.phase !== 'done'"
    class="launch"
    :class="{ 'launch--reveal': props.phase === 'reveal' }"
    :style="{ '--launch-paper': BRAND_PAPER, '--launch-ink': BRAND_INK }"
    aria-hidden="true"
  >
    <div class="launch__stage">
      <BrandMark class="launch__mark" />
      <span class="launch__word mono">capuchoo</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { BRAND_INK, BRAND_PAPER } from "@/app/theme.config";
import BrandMark from "@/shared/components/brand/BrandMark.vue";
import type { LaunchPhase } from "../composables/useLaunchSplash";

/**
 * The whole screen at launch, edge to edge under the status bar: the native splash's mark on its
 * paper (ink in dark), so the hand-over is invisible. The mark turns like the update arrow it is
 * while the name settles in beneath; on reveal a hole opens from the dot and the app appears
 * through it. Paper and ink follow the system, as the native splash does, not the app's setting.
 */
const props = defineProps<{ phase: LaunchPhase }>();
</script>

<style scoped>
@property --launch-hole {
  syntax: "<length>";
  inherits: false;
  initial-value: 0px;
}

.launch {
  --launch-surface: var(--launch-paper);
  --launch-dot: var(--launch-ink);
  position: fixed;
  inset: 0;
  z-index: 13000;
  display: grid;
  place-items: center;
  background: var(--launch-surface);
  color: var(--launch-dot);
  --launch-hole: 0px;
  -webkit-mask-image: radial-gradient(
    circle at 50% 50%,
    transparent var(--launch-hole),
    #000 calc(var(--launch-hole) + 1px)
  );
  mask-image: radial-gradient(
    circle at 50% 50%,
    transparent var(--launch-hole),
    #000 calc(var(--launch-hole) + 1px)
  );
}
@media (prefers-color-scheme: dark) {
  .launch {
    --launch-surface: var(--launch-ink);
    --launch-dot: var(--launch-paper);
  }
}

.launch__stage {
  display: grid;
  justify-items: center;
  gap: 20px;
  translate: 0 22px;
}
.launch__mark {
  width: 112px;
  height: 112px;
  animation: launch-turn 1200ms cubic-bezier(0.65, 0, 0.35, 1) 120ms infinite;
}
.launch__word {
  font-size: 15px;
  font-weight: 500;
  letter-spacing: 0.42em;
  margin-inline-start: 0.42em;
  opacity: 0;
  translate: 0 6px;
  animation: launch-word 620ms cubic-bezier(0.2, 0, 0, 1) 260ms forwards;
}

.launch--reveal {
  pointer-events: none;
  --launch-hole: 150vmax;
  transition: --launch-hole 560ms cubic-bezier(0.3, 0, 0.8, 0.15);
}
.launch--reveal .launch__mark {
  animation: none;
  scale: 1.35;
  opacity: 0;
  transition:
    scale 420ms cubic-bezier(0.3, 0, 0.8, 0.15),
    opacity 300ms linear;
}
.launch--reveal .launch__word {
  opacity: 0;
  transition: opacity 200ms linear;
}

@keyframes launch-turn {
  from {
    rotate: 0deg;
  }
  to {
    rotate: 360deg;
  }
}
@keyframes launch-word {
  to {
    opacity: 1;
    translate: 0 0;
    letter-spacing: 0.24em;
  }
}

@media (prefers-reduced-motion: reduce) {
  .launch__mark {
    animation: none;
  }
  .launch__word {
    animation: none;
    opacity: 1;
    translate: 0 0;
    letter-spacing: 0.24em;
  }
  .launch--reveal {
    --launch-hole: 0px;
    opacity: 0;
    transition: opacity 200ms linear;
  }
}
</style>
