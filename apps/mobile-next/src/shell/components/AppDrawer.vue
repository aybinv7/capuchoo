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
      <div class="flex min-w-0 flex-1 items-center gap-3">
        <BrandMark class="size-9 shrink-0 text-on-surface" />
        <div class="flex min-w-0 flex-col">
          <span class="type-title-large-emphasized truncate text-on-surface">{{ appName }}</span>
          <span class="mono type-label-small text-on-surface-variant" dir="ltr"
            >v{{ version }}</span
          >
        </div>
      </div>
      <M3IconButton :label="t('drawer.settings')" @click="go('/settings/')">
        <i-ms-settings-outline-rounded />
      </M3IconButton>
    </template>

    <div class="drawer-body flex flex-col gap-2">
      <DrawerAccount
        :current="context.current.value"
        @add="go('/accounts/sign-in/')"
        @switch="switcherOpen = true"
      />

      <div class="flex shrink-0 items-baseline justify-between px-6 pt-3 pb-1">
        <span class="type-title-small-emphasized text-primary">{{ t("drawer.apps") }}</span>
        <span
          v-if="context.apps.value.length > 0"
          class="mono type-label-small text-on-surface-variant"
        >
          {{ context.apps.value.length }}
        </span>
      </div>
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
      <nav class="drawer-links flex flex-col gap-1" :aria-label="t('drawer.more')">
        <button
          v-for="link in LINKS"
          :key="link.path"
          v-ripple
          type="button"
          class="drawer-link flex items-center gap-3 rounded-2xl px-3 py-2 text-start text-on-surface"
          @click="go(link.path)"
        >
          <span class="flex size-10 shrink-0 items-center justify-center">
            <component :is="link.icon" class="size-6 text-on-surface-variant" />
          </span>
          <span class="type-title-small flex-1">{{ t(link.label) }}</span>
          <span
            v-if="link.path === '/accounts/' && context.switcher.value.length > 0"
            class="mono type-label-medium text-on-surface-variant"
          >
            {{ context.switcher.value.length }}
          </span>
        </button>
      </nav>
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
import { vRipple } from "@cavulsqa/m3e-vue";
import { markRaw } from "vue";
import DnsIcon from "~icons/material-symbols/dns-outline-rounded";
import DownloadIcon from "~icons/material-symbols/download-rounded";
import { START_TAB } from "@/app/tabs";
import BrandMark from "@/shared/components/brand/BrandMark.vue";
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
const LINKS = [
  { path: "/accounts/", label: "drawer.servers", icon: markRaw(DnsIcon) },
  { path: "/downloads/", label: "drawer.downloads", icon: markRaw(DownloadIcon) },
] as const;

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
.drawer-links {
  margin: -8px -12px;
}
.drawer-link {
  border: 0;
  width: 100%;
  font: inherit;
  background: none;
  cursor: pointer;
}
</style>
