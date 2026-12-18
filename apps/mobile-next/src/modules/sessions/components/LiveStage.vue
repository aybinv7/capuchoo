<template>
  <div
    ref="stage"
    class="live-stage relative flex w-full items-center justify-center overflow-hidden bg-surface-container-low"
  >
    <div
      v-show="props.ready"
      dir="ltr"
      class="live-stage__frame relative overflow-hidden rounded-xl bg-surface shadow-3 transition-shadow"
      :class="props.controlling ? 'ring-2 ring-live' : ''"
      :style="frame"
    >
      <div ref="root" class="live-stage__root absolute inset-0" />
      <div
        v-if="props.interactive"
        ref="surface"
        class="live-stage__surface absolute inset-0"
        @pointerdown="gestures.onDown"
        @pointermove="gestures.onMove"
        @pointerup="gestures.onUp"
        @pointercancel="gestures.onCancel"
      />
      <span
        v-if="finger"
        class="live-stage__dot live-stage__dot--theirs bg-on-surface/40"
        :style="finger"
        aria-hidden="true"
      />
      <span
        v-if="stopped"
        :key="stopped.key"
        class="live-stage__dot live-stage__dot--stopped bg-rec/60"
        :style="stopped.style"
        aria-hidden="true"
      />
    </div>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { useIntervalFn } from "@vueuse/core";
import { useStageGestures } from "../composables/useStageGestures";

/** How long a touch on the device stays drawn. */
const TOUCH_SHOWN_MS = 1200;

/**
 * A device's screen as it streams, scaled to fit. With `interactive`, touch on it points, taps and
 * scrolls on the device; the device user's own touches show as a fading dot, and a touch the
 * device stopped - because the agent holds control - shows in the record colour.
 */
const props = defineProps<{
  ready: boolean;
  viewport: { width: number; height: number } | null;
  scale: number;
  interactive?: boolean;
  controlling?: boolean;
  touch?: { x: number; y: number; at: number } | null;
  blocked?: { x: number; y: number; at: number } | null;
}>();
const emit = defineEmits<{
  pointer: [x: number, y: number];
  pointerOff: [];
  tap: [x: number, y: number];
  scroll: [x: number, y: number, dx: number, dy: number];
}>();

const stage = useTemplateRef<HTMLElement>("stage");
const root = useTemplateRef<HTMLElement>("root");
const surface = useTemplateRef<HTMLElement>("surface");
defineExpose({ stage, root });

const gestures = useStageGestures({
  surface,
  viewport: toRef(props, "viewport"),
  scale: toRef(props, "scale"),
  controlling: computed(() => props.controlling === true),
  on: {
    pointer: (x, y) => emit("pointer", x, y),
    pointerOff: () => emit("pointerOff"),
    tap: (x, y) => emit("tap", x, y),
    scroll: (x, y, dx, dy) => emit("scroll", x, y, dx, dy),
  },
});

const now = ref(Date.now());
const { pause, resume } = useIntervalFn(() => (now.value = Date.now()), 200, { immediate: false });
watch(
  () => [props.touch, props.blocked] as const,
  ([touch, blocked]) => (touch || blocked ? resume() : pause()),
);

const frame = computed(() =>
  props.viewport
    ? {
        width: `${Math.round(props.viewport.width * props.scale)}px`,
        height: `${Math.round(props.viewport.height * props.scale)}px`,
        "--replay-scale": String(props.scale),
      }
    : undefined,
);

function at(point: { x: number; y: number }) {
  return { left: `${point.x * props.scale}px`, top: `${point.y * props.scale}px` };
}

const finger = computed(() => {
  const touch = props.touch;
  return touch && now.value - touch.at <= TOUCH_SHOWN_MS ? at(touch) : null;
});
const stopped = computed(() => {
  const blocked = props.blocked;
  return blocked && now.value - blocked.at <= TOUCH_SHOWN_MS
    ? { key: blocked.at, style: at(blocked) }
    : null;
});
</script>

<style scoped>
.live-stage {
  height: min(64vh, 600px);
}
.live-stage__root :deep(.replayer-wrapper) {
  transform: scale(var(--replay-scale, 1));
  transform-origin: top left;
}
.live-stage__root :deep(iframe) {
  border: 0;
  pointer-events: none;
}
.live-stage__surface {
  touch-action: none;
}
.live-stage__dot {
  position: absolute;
  width: 28px;
  height: 28px;
  margin: -14px 0 0 -14px;
  border-radius: 9999px;
  pointer-events: none;
}
.live-stage__dot--stopped {
  animation: live-stage-fade 1.2s var(--md-sys-motion-easing-standard, ease-out) forwards;
}
@keyframes live-stage-fade {
  to {
    opacity: 0;
    transform: scale(1.6);
  }
}
@media (prefers-reduced-motion: reduce) {
  .live-stage__dot--stopped {
    animation: none;
  }
}
</style>
