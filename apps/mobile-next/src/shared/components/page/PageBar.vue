<template>
  <header
    class="page-bar app-chrome"
    :class="{ 'page-bar--raised': props.raised, 'page-bar--revealed': props.revealed }"
  >
    <div class="page-bar__row">
      <slot name="navigation" />
      <div class="page-bar__titles" :aria-hidden="!props.revealed">
        <span class="type-title-medium truncate text-on-surface">{{ props.title }}</span>
        <span v-if="props.subtitle" class="type-label-medium truncate text-on-surface-variant">
          {{ props.subtitle }}
        </span>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <slot name="actions" />
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
/**
 * The bar of a pushed page: pinned, so back and the page's actions never scroll away, and empty
 * of everything else until it is needed. At the top it is transparent and the page's own large
 * title does the naming; once that title has scrolled under it the bar takes the surface, a
 * hairline, and the title in small - the navigation bar's material, turned upside down.
 */
const props = defineProps<{
  title: string;
  subtitle?: string;
  /** The content has scrolled under the bar. */
  raised: boolean;
  /** The page's large title is out of sight, so the bar carries it. */
  revealed: boolean;
}>();
</script>

<style scoped>
.page-bar {
  position: sticky;
  top: 0;
  z-index: 20;
  padding-top: env(safe-area-inset-top);
  background: transparent;
  transition: background-color var(--md-sys-motion-spring-fast-effects-duration)
    var(--md-sys-motion-spring-fast-effects);
}
.page-bar::after {
  position: absolute;
  inset-inline: 0;
  top: 100%;
  height: var(--app-chrome-fade);
  background: linear-gradient(to top, transparent, var(--md-sys-color-surface));
  content: "";
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--md-sys-motion-spring-fast-effects-duration)
    var(--md-sys-motion-spring-fast-effects);
}
.page-bar--raised {
  background: var(--md-sys-color-surface);
}
.page-bar--raised::after {
  opacity: 1;
}
.page-bar__row {
  display: flex;
  height: 64px;
  align-items: center;
  gap: 8px;
  padding-inline: 12px;
}
.page-bar__titles {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  opacity: 0;
  translate: 0 6px;
  transition:
    opacity var(--md-sys-motion-spring-fast-effects-duration)
      var(--md-sys-motion-spring-fast-effects),
    translate var(--md-sys-motion-spring-fast-spatial-duration)
      var(--md-sys-motion-spring-fast-spatial);
}
.page-bar--revealed .page-bar__titles {
  opacity: 1;
  translate: 0 0;
}
</style>
