<template>
  <div ref="lens" class="tab-lens" :class="{ 'tab-lens--settling': settling }" aria-hidden="true">
    <div ref="body" class="tab-lens__body" :class="{ 'tab-lens__body--shown': props.visible }">
      <component :is="glyph" v-if="glyph" class="tab-lens__icon" />
      <span v-if="props.tab" class="tab-lens__label">{{ t(props.tab.labelKey) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { TabDefinition } from "@/app/tabs";
import { clampCenter } from "@/shared/utils/navigation/tabLens";

/**
 * The pill the bottom bar lifts while a finger holds or drags across it: the destination under the
 * finger, filled glyph and name, raised well above the finger so the thumb never hides it, growing
 * up out of the tab it starts on. The bar moves it with `place`, by transform only; it keeps itself
 * inside the bar, re-measuring only when its own size or the bar's changes.
 */
const props = defineProps<{ tab: TabDefinition | null; visible: boolean }>();

const EDGE = 8;

const { t } = useI18n();
const lens = useTemplateRef<HTMLElement>("lens");
const body = useTemplateRef<HTMLElement>("body");
const settling = ref(false);

const glyph = computed(() => props.tab?.iconSelected ?? props.tab?.icon ?? null);

let width = 0;
let span = 0;
let lastX = 0;
let observer: ResizeObserver | undefined;

function write(): void {
  const el = lens.value;
  if (!el) return;
  el.style.transform = `translate3d(${clampCenter(lastX, width, span, EDGE)}px, 0, 0)`;
}

function place(x: number, settle: boolean): void {
  lastX = x;
  settling.value = settle;
  write();
}

onMounted(() => {
  const el = body.value;
  const parent = lens.value?.parentElement;
  if (!el || !parent) return;
  observer = new ResizeObserver(() => {
    width = el.offsetWidth;
    span = parent.clientWidth;
    write();
  });
  observer.observe(el);
  observer.observe(parent);
});

onBeforeUnmount(() => observer?.disconnect());

defineExpose({ place });
</script>

<style scoped>
.tab-lens {
  position: absolute;
  top: 50%;
  left: 0;
  width: 0;
  height: 0;
  pointer-events: none;
  will-change: transform;
  --tab-lens-rest: -50%;
  --tab-lens-lift: calc(-100% - 40px);
}

.tab-lens--settling {
  transition: transform var(--md-sys-motion-spring-fast-spatial-duration)
    var(--md-sys-motion-spring-fast-spatial);
}

.tab-lens__body {
  position: absolute;
  top: 0;
  left: 0;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  box-sizing: border-box;
  height: 56px;
  padding-inline: 18px 22px;
  border-radius: 9999px;
  background: var(--md-sys-color-surface-container-highest);
  box-shadow: var(--app-bevel-strong), var(--md-sys-elevation-level3, 0 6px 18px rgb(0 0 0 / 0.3));
  color: var(--md-sys-color-on-surface);
  white-space: nowrap;
  opacity: 0;
  transform: translate(-50%, var(--tab-lens-rest)) scale(0.6);
  transform-origin: 50% 100%;
  transition:
    transform var(--md-sys-motion-spring-fast-spatial-duration)
      var(--md-sys-motion-spring-fast-spatial),
    opacity var(--md-sys-motion-spring-fast-effects-duration)
      var(--md-sys-motion-spring-fast-effects);
}

.tab-lens__body--shown {
  opacity: 1;
  transform: translate(-50%, var(--tab-lens-lift)) scale(1);
  transition:
    transform var(--md-sys-motion-spring-default-spatial-duration)
      var(--md-sys-motion-spring-default-spatial),
    opacity var(--md-sys-motion-spring-fast-effects-duration)
      var(--md-sys-motion-spring-fast-effects);
}

.tab-lens__icon {
  flex: none;
  width: 1.625rem;
  height: 1.625rem;
}

.tab-lens__label {
  font: 600 1rem / 1.5rem var(--md-ref-typeface-plain);
}

@media (prefers-reduced-motion: reduce) {
  .tab-lens--settling,
  .tab-lens__body,
  .tab-lens__body--shown {
    transition: opacity var(--md-sys-motion-spring-fast-effects-duration)
      var(--md-sys-motion-spring-fast-effects);
  }

  .tab-lens__body {
    transform: translate(-50%, var(--tab-lens-lift));
  }
}
</style>
