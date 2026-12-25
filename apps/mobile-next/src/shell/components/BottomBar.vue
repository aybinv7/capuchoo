<template>
  <nav
    class="bottom-bar"
    :class="{ 'bottom-bar--hidden': !props.visible, 'bottom-bar--lifted': lens.lifted.value }"
    :aria-label="t('shell.navigation')"
    :aria-hidden="!props.visible || undefined"
    :inert="!props.visible"
    @contextmenu.prevent
  >
    <div
      ref="row"
      class="bottom-bar__row"
      @pointerdown="lens.onPointerDown"
      @click.capture="lens.swallowClick"
    >
      <div class="bottom-bar__group" :style="{ '--tab-index': markIndex }">
        <span v-if="markIndex >= 0" class="bottom-bar__indicator" aria-hidden="true" />
        <button
          v-for="(tab, index) in props.tabs"
          :key="tab.id"
          type="button"
          data-tab-slot
          class="bottom-bar__item"
          :class="{
            'bottom-bar__item--active': tab.id === props.active,
            'bottom-bar__item--lensed': lens.lifted.value && index === lens.hovered.value,
          }"
          :aria-current="tab.id === props.active ? 'page' : undefined"
          :aria-label="t(tab.labelKey)"
          @click="choose(tab.id)"
        >
          <span class="bottom-bar__glyph">
            <component
              :is="tab.id === props.active ? tab.iconSelected : tab.icon"
              class="bottom-bar__icon"
              aria-hidden="true"
            />
          </span>
        </button>
      </div>
      <TabLens ref="lensView" :tab="lensTab" :visible="lens.lifted.value" />
    </div>
  </nav>
</template>

<script setup lang="ts">
import { useHaptics } from "@cavulsqa/m3e-vue";
import type { TabDefinition } from "@/app/tabs";
import { useTabLens } from "@/shared/composables/navigation/useTabLens";
import TabLens from "./TabLens.vue";

/**
 * The bottom bar, after Polysig's (itself after the Muse and Claude apps): the destinations as
 * icons only in one centred group, the content fading into the surface above it. At rest a glyph
 * is outlined in `on-surface-variant`; the active one is filled in `on-surface` on a raised pill
 * that slides from one destination to the next. Holding a destination, or sliding sideways from
 * one, lifts a pill above the finger that names the destination under it and ticks at each new
 * one; letting go opens it (`useTabLens`). Emits `select` for another destination and `reselect`
 * for the current one. Hidden, it slides below the edge and leaves the accessibility tree.
 *
 * It comes back on a decelerating curve, never a spatial spring: a spring passes its resting place
 * before settling, and an edge-docked surface that does so lifts off the edge and shows the page
 * under it. The surface also continues below the edge, so no frame can open a gap there.
 */
const props = defineProps<{
  tabs: readonly TabDefinition[];
  active: string;
  visible: boolean;
}>();

const emit = defineEmits<{ select: [id: string]; reselect: [id: string] }>();

const { t } = useI18n();
const haptics = useHaptics();
const row = useTemplateRef<HTMLElement>("row");
const lensView = useTemplateRef<InstanceType<typeof TabLens>>("lensView");

const lens = useTabLens({
  row,
  enabled: toRef(() => props.visible),
  place: (x, settle) => lensView.value?.place(x, settle),
  tick: () => haptics.tick(),
  commit: (index) => {
    const tab = props.tabs[index];
    if (tab && tab.id !== props.active) emit("select", tab.id);
  },
});

const lensTab = computed(() => props.tabs[lens.hovered.value] ?? null);
const activeIndex = computed(() => props.tabs.findIndex((tab) => tab.id === props.active));
const markIndex = computed(() => (lens.lifted.value ? lens.hovered.value : activeIndex.value));

function choose(id: string) {
  if (id === props.active) emit("reselect", id);
  else emit("select", id);
}
</script>

<style scoped>
.bottom-bar {
  position: fixed;
  inset-inline: 0;
  bottom: 0;
  z-index: 5001;
  box-sizing: border-box;
  --app-nav-slot: min(68px, 18vw);
  --app-nav-fade: 32px;
  padding-bottom: env(safe-area-inset-bottom);
  background: var(--md-sys-color-surface);
  user-select: none;
  -webkit-touch-callout: none;
  transition: transform var(--md-sys-motion-duration-medium2)
    var(--md-sys-motion-easing-emphasized-decelerate);
}

.bottom-bar::before {
  position: absolute;
  inset-inline: 0;
  bottom: 100%;
  height: var(--app-nav-fade);
  background: linear-gradient(to bottom, transparent, var(--md-sys-color-surface));
  content: "";
  pointer-events: none;
}

.bottom-bar::after {
  position: absolute;
  inset-inline: 0;
  top: calc(100% - 1px);
  height: 24px;
  background: var(--md-sys-color-surface);
  content: "";
  pointer-events: none;
}

.bottom-bar--hidden {
  transform: translateY(calc(100% + var(--app-nav-fade)));
  transition: transform var(--md-sys-motion-duration-short4)
    var(--md-sys-motion-easing-emphasized-accelerate);
}

.bottom-bar__row {
  position: relative;
  box-sizing: border-box;
  max-width: 40rem;
  height: 64px;
  margin-inline: auto;
  touch-action: none;
}

.bottom-bar__group {
  position: relative;
  display: flex;
  align-items: stretch;
  width: fit-content;
  height: 100%;
  margin-inline: auto;
}

.bottom-bar__indicator {
  --dir: 1;
  position: absolute;
  top: 50%;
  inset-inline-start: calc((var(--app-nav-slot) - 60px) / 2);
  width: 60px;
  height: 40px;
  margin-top: -20px;
  border-radius: 9999px;
  background: var(--md-sys-color-surface-container-highest);
  box-shadow: var(--app-bevel);
  transform: translateX(calc(var(--tab-index) * var(--app-nav-slot) * var(--dir)));
  transition:
    transform var(--md-sys-motion-spring-default-spatial-duration)
      var(--md-sys-motion-spring-default-spatial),
    opacity var(--md-sys-motion-spring-fast-effects-duration)
      var(--md-sys-motion-spring-fast-effects);
  pointer-events: none;
}

:global([dir="rtl"] .bottom-bar__indicator) {
  --dir: -1;
}

.bottom-bar__item {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  position: relative;
  width: var(--app-nav-slot);
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--md-sys-color-on-surface-variant);
  cursor: pointer;
  transition: color var(--md-sys-motion-spring-fast-effects-duration)
    var(--md-sys-motion-spring-fast-effects);
  -webkit-tap-highlight-color: transparent;
}

.bottom-bar__item:active .bottom-bar__glyph {
  transform: scale(0.9);
}

.bottom-bar--lifted .bottom-bar__item {
  color: var(--md-sys-color-on-surface-variant);
}

.bottom-bar--lifted .bottom-bar__item:active .bottom-bar__glyph {
  transform: none;
}

.bottom-bar--lifted .bottom-bar__item--lensed,
.bottom-bar__item--active {
  color: var(--md-sys-color-on-surface);
}

.bottom-bar__glyph {
  position: relative;
  display: inline-flex;
  transition: transform var(--md-sys-motion-spring-fast-spatial-duration)
    var(--md-sys-motion-spring-fast-spatial);
}

.bottom-bar__icon {
  width: 1.5rem;
  height: 1.5rem;
}
</style>
