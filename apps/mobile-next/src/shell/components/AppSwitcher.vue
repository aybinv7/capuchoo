<template>
  <TopSheet
    :open="switcher.open.value"
    :label="t('appSwitcher.choose')"
    :tall="searchable"
    @update:open="switcher.set"
    @closed="term = ''"
  >
    <template #header>
      <div class="flex min-h-16 items-center gap-2 ps-6 pe-2 pt-1">
        <div class="min-w-0 flex-1">
          <h2 class="type-title-large-emphasized m-0 flex items-baseline gap-2 text-on-surface">
            {{ t("appSwitcher.title") }}
            <span
              v-if="choices.apps.value.length > 0"
              class="mono type-label-medium text-on-surface-variant"
            >
              {{ choices.apps.value.length }}
            </span>
          </h2>
          <p
            v-if="choices.organization.value"
            class="type-body-medium m-0 truncate text-on-surface-variant"
          >
            {{ choices.organization.value }}
          </p>
        </div>
        <M3IconButton :label="t('shell.dismiss')" @click="switcher.close">
          <i-ms-close-rounded />
        </M3IconButton>
      </div>
      <M3SearchBar
        v-if="searchable"
        v-model="term"
        class="mx-4 mt-1 mb-2"
        :placeholder="t('appSwitcher.search')"
        :clear-label="t('appSwitcher.clearSearch')"
      >
        <template #leading><i-ms-search-rounded /></template>
      </M3SearchBar>
    </template>

    <AppGrid
      v-if="shown.length > 0"
      :apps="shown"
      :selected-id="choices.selectedId.value"
      @choose="choose"
    />
    <p
      v-else-if="term.trim()"
      class="type-body-medium m-0 px-6 py-4 text-on-surface-variant"
      role="status"
    >
      {{ t("appSwitcher.noMatch", { term }) }}
    </p>
    <div v-else-if="choices.loaded.value" class="flex flex-col items-start gap-4 px-6 py-4">
      <p class="type-body-medium m-0 text-on-surface-variant">{{ t("appSwitcher.empty") }}</p>
      <M3Button variant="tonal" size="s" @click="openDrawer">
        <template #icon><i-ms-swap-horiz-rounded /></template>
        {{ t("drawer.account.switch") }}
      </M3Button>
    </div>
  </TopSheet>
</template>

<script setup lang="ts">
import { scrollSectionToTop } from "@/shared/utils/navigation/sectionScroll";
import { useAppChoices } from "../composables/useAppChoices";
import { filterApps } from "../utils/filterApps";
import AppGrid from "./AppGrid.vue";
import TopSheet from "./TopSheet.vue";

/** Two rows of the grid on a phone: past that, typing finds an app faster than looking. */
const SEARCH_FROM = 8;

/**
 * Chooses the app every section is about, from the face beside the menu button. Choosing keeps the
 * section that is open, so the same question - which builds, which errors - can be asked of one app
 * after another. An organization without apps offers the way to another organization instead.
 */
const { t } = useI18n();
const switcher = useAppSwitcher();
const drawer = useDrawer();
const choices = useAppChoices();
const { active } = useActiveTab();
const term = ref("");

const searchable = computed(() => choices.apps.value.length > SEARCH_FROM);
const shown = computed(() => filterApps(choices.apps.value, searchable.value ? term.value : ""));

function choose(appId: string) {
  if (appId !== choices.selectedId.value) {
    choices.choose(appId);
    scrollSectionToTop(active.value, "instant");
  }
  switcher.close();
}

function openDrawer() {
  switcher.close();
  drawer.show();
}
</script>
