<template>
  <M3SideSheet
    side="start"
    :width="320"
    :open="drawer.open.value"
    :label="t('drawer.label')"
    :close-label="t('shell.dismiss')"
    @update:open="drawer.set"
  >
    <template #header>
      <div class="flex w-full items-baseline justify-between px-6 pt-4 pb-3">
        <span class="type-title-large-emphasized text-on-surface">{{ appName }}</span>
        <span class="mono type-label-small text-on-surface-variant">{{ version }}</span>
      </div>
    </template>

    <div class="flex flex-col gap-2 pb-4">
      <DrawerAccount @add="go('/accounts/')" />

      <SectionHeader :title="t('drawer.apps')" />
      <p class="type-body-medium m-0 px-6 text-on-surface-variant">{{ t("drawer.noApps") }}</p>
    </div>

    <template #footer>
      <M3List variant="standard" class="pb-2">
        <M3ListItem :headline="t('drawer.downloads')" clickable @click="go('/downloads/')">
          <template #leading><i-ms-download-rounded /></template>
        </M3ListItem>
        <M3ListItem :headline="t('drawer.settings')" clickable @click="go('/settings/')">
          <template #leading><i-ms-settings-outline-rounded /></template>
        </M3ListItem>
      </M3List>
    </template>
  </M3SideSheet>
</template>

<script setup lang="ts">
import DrawerAccount from "./DrawerAccount.vue";

/**
 * The drawer, after the Claude app's: context on the left edge, one swipe or tap away. It holds
 * everything that is not a section of the current app - the account and organization, the apps
 * to switch between, downloads, settings - so the bottom bar can stay about the app itself.
 */
const { t } = useI18n();
const drawer = useDrawer();
const { active, open } = useActiveTab();
const appName = __APP_NAME__;
const version = __APP_VERSION__;

function go(path: string) {
  drawer.close();
  open(active.value, path);
}
</script>
