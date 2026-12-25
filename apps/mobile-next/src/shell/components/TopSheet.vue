<template>
  <Teleport to="body">
    <Transition
      :name="reducedMotion ? 'top-sheet-fade' : 'top-sheet'"
      @after-enter="settled = true"
      @before-leave="settled = false"
      @after-leave="emit('closed')"
    >
      <div v-if="open" class="top-sheet-layer" :style="layer">
        <div class="top-sheet-layer__scrim" aria-hidden="true" @click="open = false" />
        <section
          ref="panel"
          class="top-sheet"
          :class="{ 'top-sheet--tall': props.tall }"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          :aria-label="props.label"
        >
          <header v-if="$slots.header" class="top-sheet__header"><slot name="header" /></header>
          <div class="top-sheet__body"><slot /></div>
          <div class="top-sheet__grip" aria-hidden="true" v-on="gripEvents">
            <span class="top-sheet__handle" />
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { useFocusTrap, useOverlay } from "@cavulsqa/m3e-vue";
import { useSheetDrag } from "../composables/useSheetDrag";

/**
 * A modal sheet hung from the top edge, for choosing something the top bar names: it opens from
 * where the button is, leaves the lower part of the page in sight, and keeps a search field and its
 * results above the keyboard. `header` stays put while the body scrolls. It takes the height of
 * its content up to about 70% of the screen; `tall` holds that height, for content a search shrinks.
 *
 * It closes from the scrim, Android back, Escape, or by pushing its grip up. Like the bottom bar it
 * moves on decelerating curves rather than a spatial spring, which would pull it off the edge it
 * hangs from. With reduced motion it fades in place.
 */
const props = defineProps<{ label: string; tall?: boolean }>();
const emit = defineEmits<{ closed: [] }>();
const open = defineModel<boolean>("open", { required: true });

const panel = useTemplateRef<HTMLElement>("panel");
const settled = shallowRef(false);
const reducedMotion = useReducedMotion();

const { layer } = useOverlay({
  open,
  dismissible: true,
  onClose: () => {
    open.value = false;
  },
});
useFocusTrap(panel, settled);

const drag = useSheetDrag(panel, () => {
  open.value = false;
});
const gripEvents = {
  pointerdown: drag.onPointerdown,
  pointermove: drag.onPointermove,
  pointerup: drag.onPointerup,
  pointercancel: drag.onPointercancel,
};
</script>

<style scoped>
.top-sheet-layer {
  position: fixed;
  inset: 0;
  z-index: var(--m3-overlay-z, 12000);
}

.top-sheet-layer__scrim {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--md-sys-color-scrim) 32%, transparent);
}

.top-sheet {
  --top-sheet-height: min(100dvh, max(70dvh, 26rem));
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  max-width: 40rem;
  max-height: var(--top-sheet-height);
  margin-inline: auto;
  padding-top: env(safe-area-inset-top);
  border-end-start-radius: 28px;
  border-end-end-radius: 28px;
  background: var(--md-sys-color-surface-container-low);
  color: var(--md-sys-color-on-surface);
  box-shadow: var(--md-sys-elevation-level1);
  outline: none;
  overflow: hidden;
  transform: translateY(var(--top-sheet-drag, 0px));
  transition: transform var(--md-sys-motion-duration-medium1)
    var(--md-sys-motion-easing-emphasized-decelerate);
}

.top-sheet--tall {
  height: var(--top-sheet-height);
}

.top-sheet[data-dragging] {
  transition: none;
}

.top-sheet__header {
  flex: none;
}

.top-sheet__body {
  flex: 1 1 auto;
  min-height: 0;
  padding-bottom: 16px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.top-sheet__grip {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  height: 32px;
  cursor: grab;
  touch-action: none;
}

.top-sheet__grip::before {
  position: absolute;
  inset-inline: 0;
  bottom: 100%;
  height: 24px;
  background: linear-gradient(to bottom, transparent, var(--md-sys-color-surface-container-low));
  content: "";
  pointer-events: none;
}

.top-sheet__handle {
  width: 32px;
  height: 4px;
  border-radius: 2px;
  background: var(--md-sys-color-on-surface-variant);
  opacity: 0.4;
}

.top-sheet-enter-active {
  transition: opacity var(--md-sys-motion-duration-medium4);
}

.top-sheet-leave-active {
  transition: opacity var(--md-sys-motion-duration-short4);
}

.top-sheet-enter-active .top-sheet {
  transition: transform var(--md-sys-motion-duration-medium4)
    var(--md-sys-motion-easing-emphasized-decelerate);
}

.top-sheet-leave-active .top-sheet {
  transition: transform var(--md-sys-motion-duration-short4)
    var(--md-sys-motion-easing-emphasized-accelerate);
}

.top-sheet-enter-active .top-sheet-layer__scrim,
.top-sheet-leave-active .top-sheet-layer__scrim {
  transition: opacity var(--md-sys-motion-duration-short4) linear;
}

.top-sheet-enter-active .top-sheet__body {
  transition: opacity var(--md-sys-motion-duration-medium2) var(--md-sys-motion-duration-short2)
    linear;
}

.top-sheet-enter-from .top-sheet,
.top-sheet-leave-to .top-sheet {
  transform: translateY(calc(-100% - 16px));
}

.top-sheet-enter-from .top-sheet__body,
.top-sheet-enter-from .top-sheet-layer__scrim,
.top-sheet-leave-to .top-sheet-layer__scrim {
  opacity: 0;
}

.top-sheet-fade-enter-active,
.top-sheet-fade-leave-active {
  transition: opacity var(--md-sys-motion-duration-short4) linear;
}

.top-sheet-fade-enter-from,
.top-sheet-fade-leave-to {
  opacity: 0;
}
</style>
