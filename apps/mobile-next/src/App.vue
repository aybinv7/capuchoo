<template>
  <F7App v-bind="parameters">
    <M3NavigationRail
      v-if="rail"
      class="app-shell__rail"
      :model-value="active"
      :label="t('shell.navigation')"
      @update:model-value="selectTab"
      @reselect="reselect"
    >
      <template #header>
        <M3IconButton :label="t('shell.openMenu')" @click="drawer.show">
          <i-ms-menu-rounded />
        </M3IconButton>
      </template>
      <M3NavigationItem
        v-for="tab in visibleTabs"
        :key="tab.id"
        :value="tab.id"
        :label="t(tab.labelKey)"
      >
        <template #icon="{ selected }">
          <component :is="selected ? tab.iconSelected : tab.icon" />
        </template>
      </M3NavigationItem>
    </M3NavigationRail>

    <F7Views tabs class="app-shell__views">
      <F7View
        v-for="(tab, index) in tabs"
        :id="`view-${tab.id}`"
        :key="tab.id"
        :main="index === 0"
        :tab="true"
        :tab-active="index === 0"
        :url="`/${tab.id}/`"
      />
    </F7Views>

    <BottomBar
      v-if="!rail"
      :tabs="visibleTabs"
      :active="active"
      :visible="navVisible"
      @select="selectTab"
      @reselect="reselect"
    />

    <AppDrawer />
    <AppSwitcher />

    <ShareSheet />
    <UpdateSheet />

    <M3SnackbarHost :close-label="t('shell.dismiss')" />
    <M3NotificationHost
      :close-label="t('shell.dismiss')"
      :label="t('shell.notification')"
      :more-label="notificationsMore"
      :less-label="t('shell.notificationsLess')"
      :clear-label="t('shell.notificationsClear')"
    />
    <M3DialogHost />
    <M3ActionSheetHost />
    <LaunchSplash :phase="launch.phase.value" />
  </F7App>
</template>

<script setup lang="ts">
import { START_TAB, tabs } from "@/app/tabs";
import { initCapacitor } from "@/plugins/capacitor";
import { framework7Parameters } from "@/plugins/framework7.plugin";
import { warmRoutes } from "@/shared/utils/lazyRoute";
import { scrollSectionToTop } from "@/shared/utils/navigation/sectionScroll";
import AppDrawer from "@/shell/components/AppDrawer.vue";
import AppSwitcher from "@/shell/components/AppSwitcher.vue";
import BottomBar from "@/shell/components/BottomBar.vue";
import LaunchSplash from "@/shell/components/LaunchSplash.vue";
import ShareSheet from "@/shell/components/share/ShareSheet.vue";
import UpdateSheet from "@/shell/components/update/UpdateSheet.vue";
import { useAccountSyncHandler } from "@/shell/composables/useAccountSyncHandler";
import { useAppSyncHandler } from "@/shell/composables/useAppSyncHandler";
import { useDownloadHandler } from "@/shell/composables/useDownloadHandler";
import { useDrawerSwipe } from "@/shell/composables/useDrawerSwipe";
import { useInboxHandler } from "@/shell/composables/useInboxHandler";
import { useLiveFeedHandler } from "@/shell/composables/useLiveFeedHandler";
import { useLaunchSplash } from "@/shell/composables/useLaunchSplash";
import { useInsightSyncHandler } from "@/shell/composables/useInsightSyncHandler";
import { usePushHandler } from "@/shell/composables/usePushHandler";
import { useSelfUpdateHandler } from "@/shell/composables/useSelfUpdateHandler";
import { useWorkspaceResolver } from "@/shell/composables/useWorkspaceResolver";

const { t } = useI18n();
const parameters = framework7Parameters();
const windowClass = useWindowClass();
const { active, show } = useActiveTab();
const { isVisible, isReserved, setScrollHidden } = useNavigationVisibility();
const drawer = useDrawer();
const visibleTabs = useVisibleTabs();
const launch = useLaunchSplash();
const reducedMotion = useReducedMotion();

useAccountSyncHandler();
useWorkspaceResolver();
useAppSyncHandler();
useDownloadHandler();
useInboxHandler();
useInsightSyncHandler();
useLiveFeedHandler();
usePushHandler();
useSelfUpdateHandler();
useDrawerSwipe({
  enabled: () => !drawer.open.value && (f7?.views?.current?.router?.history.length ?? 2) <= 1,
  open: drawer.show,
});

function notificationsMore(count: number) {
  return t("shell.notificationsMore", { count }, count);
}

const rail = computed(() => windowClass.value !== "compact");
const navVisible = computed(() => !rail.value && isVisible.value);
const navReserved = computed(() => !rail.value && isReserved.value);

/**
 * How much of the bottom edge the bar occupies, for everything that floats above it: page padding,
 * FABs, the floating toolbar, snackbars. One variable on the root, so nothing measures the bar.
 * Page padding keeps the row while the bar is only scrolled away; what floats follows the bar.
 */
watchEffect(() => {
  const root = document.documentElement.style;
  root.setProperty("--app-nav-offset", navReserved.value ? "64px" : "0px");
  root.setProperty("--m3-snackbar-offset", navVisible.value ? "64px" : "0px");
  root.setProperty("--m3-floating-toolbar-offset", navVisible.value ? "64px" : "0px");
});

function selectTab(id: string | undefined) {
  if (id) show(id);
}

watch(active, () => setScrollHidden(false));

/** A role change can take away the section on screen; the overview is always offered. */
watch(visibleTabs, (offered) => {
  if (!offered.some((tab) => tab.id === active.value)) show(START_TAB);
});

/** M3: tapping the current destination returns to its root, or scrolls its root to the top. */
function reselect(id: string) {
  const view = f7.views.get(`#view-${id}`);
  const router = view?.router;
  if (router && router.history.length > 1) {
    router.back(router.history[0], { force: true });
    return;
  }
  scrollSectionToTop(id, "smooth");
}

onMounted(() => {
  launch.handOver();
  f7ready(async (instance) => {
    useNavigationGuard();
    try {
      await initCapacitor(instance);
    } finally {
      void launch.play(instance, reducedMotion.value).then(warmRoutes);
    }
  });
});
</script>
