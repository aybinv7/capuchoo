<template>
  <div ref="anchor" class="brand-pull" :style="{ top: `${top}px` }">
    <div
      v-show="visible"
      class="brand-pull__disc bevel"
      :class="{ 'brand-pull__disc--spinning': refreshing }"
      :style="{ transform: `translate3d(-50%, ${offset}px, 0)` }"
    >
      <span class="brand-pull__turn" :style="{ transform: `rotate(${rotation}deg)` }">
        <BrandMark class="brand-pull__mark" :progress="refreshing ? 1 : fraction" />
      </span>
    </div>
    <span class="m3-visually-hidden" aria-live="polite">{{ refreshing ? props.label : "" }}</span>
  </div>
</template>

<script setup lang="ts">
import {
  animateSpring,
  MOTION_SCHEMES,
  pullArmed,
  pullFraction,
  pullIndicatorOffset,
  pullOverRotation,
  type SpringAnimation,
} from "@cavulsqa/m3e";
import { type ScrollTarget, useScrollContainer } from "@cavulsqa/m3e-vue";
import { usePullGesture } from "@/shared/composables/gesture/usePullGesture";
import BrandMark from "./BrandMark.vue";

/**
 * Pull to refresh with the Capuchoo mark - a C that bends into an update arrow, so the brand is
 * the refresh glyph. Pulling draws the arc; at the threshold the arrowhead pops with a tick, the
 * moment release will refresh; while refreshing the mark turns like the update it stands for.
 * M3's own physics and springs (`pullFraction`, the expressive spatial spring), on a bevelled
 * paper disc instead of M3's shape-morphing indicator. Same props as `M3PullToRefresh`.
 */
const props = withDefaults(
  defineProps<{
    refresh: () => Promise<unknown> | unknown;
    label?: string;
    disabled?: boolean;
    scrollTarget?: ScrollTarget;
  }>(),
  { label: "Refreshing", disabled: false, scrollTarget: undefined },
);
const emit = defineEmits<{ error: [error: unknown] }>();

const anchor = useTemplateRef<HTMLElement>("anchor");
const fraction = shallowRef(0);
const refreshing = shallowRef(false);
const top = shallowRef(0);
const haptics = useHaptics();
const reduced = useReducedMotion();
const spring = MOTION_SCHEMES.expressive.defaultSpatial.spring;
let animation: SpringAnimation | null = null;
let wasArmed = false;

const scroller = useScrollContainer(
  anchor,
  () => props.scrollTarget,
  () => undefined,
);
const offset = computed(() => pullIndicatorOffset(fraction.value));
const rotation = computed(() => (refreshing.value ? 0 : pullOverRotation(fraction.value)));
const visible = computed(() => fraction.value > 0.001 || refreshing.value);

function measureTop() {
  const bar = scroller.value?.querySelector<HTMLElement>(":scope > .m3-app-bar");
  top.value = bar ? bar.offsetHeight : 0;
}

function settleTo(target: number, velocity = 0): Promise<boolean> {
  animation?.stop();
  animation = animateSpring({
    from: fraction.value,
    to: target,
    spring,
    velocity,
    restDelta: 0.002,
    instant: reduced.value,
    onFrame: (value) => (fraction.value = Math.max(0, value)),
  });
  return animation.finished;
}

async function run() {
  refreshing.value = true;
  haptics.confirm();
  void settleTo(1);
  try {
    await props.refresh();
  } catch (error) {
    emit("error", error);
  } finally {
    await settleTo(0);
    refreshing.value = false;
  }
}

usePullGesture({
  scroller,
  enabled: () => !props.disabled && !refreshing.value,
  onPull(distance) {
    animation?.stop();
    if (fraction.value === 0) measureTop();
    fraction.value = pullFraction(distance);
    const armed = pullArmed(distance);
    if (armed !== wasArmed) {
      wasArmed = armed;
      haptics.tick();
    }
  },
  onRelease(distance) {
    wasArmed = false;
    if (pullArmed(distance)) void run();
    else void settleTo(0);
  },
});

onBeforeUnmount(() => animation?.stop());
</script>

<style scoped>
.brand-pull {
  position: sticky;
  z-index: 2;
  height: 0;
  overflow: visible;
  pointer-events: none;
}
.brand-pull__disc {
  position: absolute;
  top: 0;
  left: 50%;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface);
  box-shadow: var(--md-sys-elevation-level2);
  will-change: transform;
}
.brand-pull__turn {
  display: grid;
  place-items: center;
}
.brand-pull__mark {
  width: 30px;
  height: 30px;
}
.brand-pull__disc--spinning .brand-pull__mark {
  animation: brand-pull-turn 1100ms cubic-bezier(0.45, 0.05, 0.25, 1) infinite;
}
@keyframes brand-pull-turn {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .brand-pull__disc--spinning .brand-pull__mark {
    animation: brand-pull-breathe 1400ms ease-in-out infinite alternate;
  }
  @keyframes brand-pull-breathe {
    from {
      opacity: 1;
    }
    to {
      opacity: 0.45;
    }
  }
}
</style>
