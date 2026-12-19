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

    <div class="drawer-body flex flex-col gap-2">
      <DrawerAccount
        :current="context.current.value"
        @add="go('/accounts/sign-in/')"
        @switch="switcherOpen = true"
      />

      <SectionHeader class="shrink-0" :title="t('drawer.apps')" />
      <div class="drawer-body__apps min-h-0 flex-1 overflow-y-auto pb-4">
        <DrawerApps
          :apps="context.apps.value"
          :selected-id="context.appId.value"
          :empty-text="context.current.value ? t('drawer.emptyOrganization') : t('drawer.noApps')"
          @open="openApp"
        />
      </div>
    </div>

    <template #footer>
      <M3List variant="standard" class="pb-2">
        <M3ListItem
          v-if="context.appId.value"
          :headline="t('drawer.appSettings')"
          clickable
          @click="go('/app-settings/')"
        >
          <template #leading><i-ms-tune-rounded /></template>
        </M3ListItem>
        <M3ListItem :headline="t('drawer.servers')" clickable @click="go('/accounts/')">
          <template #leading><i-ms-dns-outline-rounded /></template>
        </M3ListItem>
        <M3ListItem :headline="t('drawer.downloads')" clickable @click="go('/downloads/')">
          <template #leading><i-ms-download-rounded /></template>
        </M3ListItem>
        <M3ListItem :headline="t('drawer.settings')" clickable @click="go('/settings/')">
          <template #leading><i-ms-settings-outline-rounded /></template>
        </M3ListItem>
      </M3List>
    </template>
  </M3SideSheet>

  <AccountSwitcher
    v-model:open="switcherOpen"
    :accounts="context.switcher.value"
    :account-id="session.accountId.value"
    :organization-id="session.organizationId.value"
    @choose="choose"
    @sign-in-again="signInAgain"
    @add="fromSwitcher('/accounts/sign-in/')"
    @manage="fromSwitcher('/accounts/')"
  />
</template>

<script setup lang="ts">
import { START_TAB } from "@/app/tabs";
import { useSession } from "@/shared/session/useSession";
import { useDrawerContext } from "../composables/useDrawerContext";
import AccountSwitcher from "./AccountSwitcher.vue";
import DrawerAccount from "./DrawerAccount.vue";
import DrawerApps from "./DrawerApps.vue";

/**
 * The drawer, after the Claude app's: context on the left edge, one swipe or tap away. It holds
 * everything that is not a section of the current app - the account and organization, the apps
 * to switch between, servers, downloads, settings - so the bottom bar stays about the app itself.
 * Only the apps scroll: the account card above them stays put however many apps an organization
 * has, so the context is never pushed out of sight.
 */
const { t } = useI18n();
const drawer = useDrawer();
const session = useSession();
const context = useDrawerContext();
const { active, open, show } = useActiveTab();
const switcherOpen = ref(false);
const appName = __APP_NAME__;
const version = __APP_VERSION__;

function go(path: string) {
  drawer.close();
  open(active.value, path);
}

function openApp(appId: string) {
  context.openApp(appId);
  drawer.close();
  show(START_TAB);
}

function choose(accountId: string, organizationId: string) {
  context.switchTo(accountId, organizationId);
  switcherOpen.value = false;
}

function fromSwitcher(path: string) {
  switcherOpen.value = false;
  go(path);
}

function signInAgain(endpoint: string, email: string) {
  fromSwitcher(`/accounts/sign-in/?${new URLSearchParams({ endpoint, email }).toString()}`);
}
</script>

<style scoped>
:global(.m3-side-sheet__body:has(> .drawer-body)) {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.drawer-body {
  min-height: 0;
  flex: 1;
}
.drawer-body__apps {
  overscroll-behavior: contain;
}
</style>
