<template>
  <ul ref="grid" class="app-grid m-0 list-none px-4 pt-1" :aria-label="t('appSwitcher.title')">
    <li v-for="app in props.apps" :key="app.id" class="app-grid__cell">
      <button
        v-ripple
        type="button"
        class="app-grid__app flex w-full flex-col items-center gap-2 text-center text-on-surface"
        :aria-current="app.id === props.selectedId ? 'true' : undefined"
        @click="emit('choose', app.id)"
      >
        <MonogramTile
          :name="app.name"
          :image="app.icon_url"
          size="xl"
          :class="
            app.id === props.selectedId ? 'outline-2 outline-offset-2 outline-select' : undefined
          "
        />
        <span
          class="app-grid__name"
          :class="
            app.id === props.selectedId
              ? 'type-label-medium-emphasized'
              : 'type-label-medium text-on-surface-variant'
          "
        >
          {{ app.name }}
        </span>
      </button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";
import type { App } from "@/domains/accounts/accounts.repository";
import MonogramTile from "@/shared/components/identity/MonogramTile.vue";

/**
 * The organization's apps the way a store or a launcher shows them: a large face over its name,
 * four across on a phone and more on a wider screen. The app in context wears the select ring and
 * is scrolled into sight when the grid opens. Rows off screen are neither laid out nor painted, so
 * an organization with hundreds of apps scrolls like one with ten.
 */
const props = defineProps<{ apps: readonly App[]; selectedId: string | null }>();
const emit = defineEmits<{ choose: [appId: string] }>();

const { t } = useI18n();
const grid = useTemplateRef<HTMLElement>("grid");

onMounted(() => {
  grid.value?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
});
</script>

<style scoped>
.app-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
  gap: 4px 8px;
}

.app-grid__cell {
  content-visibility: auto;
  contain-intrinsic-size: auto 124px;
}

.app-grid__app {
  height: 100%;
  padding: 10px 2px 8px;
  border: 0;
  border-radius: 20px;
  background: none;
  font: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.app-grid__name {
  display: -webkit-box;
  width: 100%;
  min-height: calc(2 * var(--md-sys-typescale-label-medium-line-height));
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
</style>
