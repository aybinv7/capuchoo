<template>
  <div v-if="props.apps.length > 0" class="flex flex-col gap-1 px-3">
    <M3SearchBar
      v-if="props.apps.length > SEARCH_FROM"
      v-model="term"
      class="mb-2"
      :placeholder="t('drawer.searchApps')"
      :clear-label="t('drawer.clearSearch')"
    >
      <template #leading><i-ms-search-rounded /></template>
    </M3SearchBar>
    <button
      v-for="app in shown"
      :key="app.id"
      v-ripple
      type="button"
      class="drawer-app flex items-center gap-3 rounded-2xl px-3 py-2 text-start"
      :class="app.id === props.selectedId ? 'bg-surface-container-highest' : ''"
      :aria-current="app.id === props.selectedId ? 'page' : undefined"
      @click="emit('open', app.id)"
    >
      <MonogramTile :name="app.name" :image="app.icon_url" size="m" />
      <span class="min-w-0 flex-1">
        <span class="type-title-small block truncate text-on-surface">{{ app.name }}</span>
        <span class="mono type-label-small block truncate text-on-surface-variant" dir="ltr">
          {{ app.bundle_id }}
        </span>
      </span>
      <span
        v-if="app.id === props.selectedId"
        class="size-2 shrink-0 rounded-full bg-select"
        :aria-label="t('identity.current')"
      />
    </button>
    <p v-if="shown.length === 0" class="type-body-medium m-0 px-3 py-4 text-on-surface-variant">
      {{ t("drawer.noAppMatches", { term }) }}
    </p>
  </div>
  <p v-else class="type-body-medium m-0 px-6 text-on-surface-variant">{{ props.emptyText }}</p>
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";
import type { App } from "@/domains/accounts/accounts.repository";
import MonogramTile from "@/shared/components/identity/MonogramTile.vue";

const SEARCH_FROM = 6;

/**
 * The organization's apps as the drawer's destinations: a square face (the app's icon when it has
 * one), the name, the bundle id in mono. The app in context sits on a raised pill with the select
 * dot. Past six apps a search narrows them, by name or bundle id.
 */
const props = defineProps<{ apps: App[]; selectedId: string | null; emptyText: string }>();
const emit = defineEmits<{ open: [appId: string] }>();
const { t } = useI18n();
const term = ref("");

const shown = computed(() => {
  const needle = term.value.trim().toLocaleLowerCase();
  if (!needle) return props.apps;
  return props.apps.filter(
    (app) =>
      app.name.toLocaleLowerCase().includes(needle) ||
      app.bundle_id.toLocaleLowerCase().includes(needle),
  );
});
</script>

<style scoped>
.drawer-app {
  border: 0;
  width: 100%;
  font: inherit;
  cursor: pointer;
  transition: background-color var(--md-sys-motion-spring-fast-effects-duration)
    var(--md-sys-motion-spring-fast-effects);
}
</style>
