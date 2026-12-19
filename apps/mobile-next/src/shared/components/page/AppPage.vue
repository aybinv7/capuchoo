<template>
  <F7Page ref="page" :name="props.name" class="app-page" @page:beforeout="leave">
    <M3TopAppBar
      v-if="!props.immersive"
      :title="props.title"
      :subtitle="props.subtitle"
      :variant="props.variant ?? (props.back ? 'small' : 'medium')"
      :scroll-behavior="props.scrollBehavior ?? SCROLL_BEHAVIOR.topAppBar"
    >
      <template #navigation>
        <M3IconButton v-if="props.back" :label="t('shell.back')" @click="goBack">
          <i-ms-arrow-back-rounded class="rtl:-scale-x-100" />
        </M3IconButton>
        <M3IconButton v-else :label="t('shell.openMenu')" @click="drawer.show">
          <i-ms-menu-rounded />
        </M3IconButton>
      </template>
      <template #actions>
        <RoleMarker v-if="access.overridden.value" :role="access.role.value" @open="openAdvanced" />
        <slot name="actions" />
        <M3IconButton
          v-if="!props.back"
          :label="unread > 0 ? t('shell.inboxUnread', { count: unread }, unread) : t('shell.inbox')"
          @click="openInbox"
        >
          <M3Badge :count="unread" :max="99" :hidden="unread === 0">
            <i-ms-notifications-unread-outline-rounded v-if="unread > 0" />
            <i-ms-notifications-outline-rounded v-else />
          </M3Badge>
        </M3IconButton>
      </template>
      <template v-if="$slots.bottom" #bottom><slot name="bottom" /></template>
    </M3TopAppBar>

    <slot />

    <template #fixed>
      <div v-if="$slots.fab" class="app-page__fab"><slot name="fab" /></div>
      <slot name="fixed" />
    </template>
  </F7Page>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from "vue";
import { useHideOnScroll } from "@cavulsqa/m3e-vue";
import { SCROLL_BEHAVIOR, type ScrollBehaviorConfig } from "@/app/scroll.config";
import { useAccess } from "@/shared/access/useAccess";
import { inboxBadge } from "@/shared/inbox/inboxBadge";

/**
 * Every routed screen is an `AppPage`: the Framework7 page (lifecycle, transitions, the scroller)
 * with an M3 top app bar pinned in it. A section root gets the medium flexible bar, the drawer's
 * menu button and the inbox bell; a pushed page (`back`) gets the small bar with a back button and
 * hides the navigation bar for as long as it is mounted. While a local role override is active,
 * every bar carries the marker that says so.
 *
 * An `immersive` page has no bar at all: its content runs under the status bar and brings its own
 * way back, for a screen whose subject is a picture - the session replay.
 *
 * Slots: `actions` (trailing icon buttons), `bottom` (tabs or a filter pinned under the bar),
 * default (the content), `fab`, `fixed` (anything else outside the scroller).
 *
 * The page root's `class` must stay static. framework7-vue keeps the router's position class in a
 * non-reactive variable, so any re-render of the root's class during a transition writes back a
 * stale value, strips `page-next`, and the router waits for an animation that never runs - locked,
 * back included. Whether a FAB is present is read by CSS (`:has`) for that reason.
 */
const props = defineProps<{
  title: string;
  subtitle?: string;
  variant?: "small" | "medium" | "large";
  back?: boolean;
  immersive?: boolean;
  name?: string;
  scrollBehavior?: ScrollBehaviorConfig["topAppBar"];
}>();

const { t } = useI18n();
const drawer = useDrawer();
const access = useAccess();
const unread = inboxBadge.unread;
const page = useTemplateRef<ComponentPublicInstance>("page");
const pageElement = computed(() => (page.value?.$el as HTMLElement | undefined) ?? null);
const router = useViewRouter(pageElement);

if (props.back) useHiddenNavigation();

const content = shallowRef<HTMLElement | null>(null);
const { setScrollHidden } = useNavigationVisibility();
const onScreen = () =>
  !!pageElement.value?.classList.contains("page-current") &&
  !!pageElement.value.closest(".view.tab-active");
const navigationHide = useHideOnScroll(content, {
  enabled: () => SCROLL_BEHAVIOR.navigationBar === "hideOnScroll" && !props.back && onScreen(),
});

watch(navigationHide.hidden, (hidden) => {
  if (onScreen()) setScrollHidden(hidden);
});

onMounted(() => {
  content.value = pageElement.value?.querySelector<HTMLElement>(":scope > .page-content") ?? null;
});

function leave() {
  navigationHide.reset();
  setScrollHidden(false);
}

function goBack() {
  router.back();
}

function openInbox() {
  router.navigate("/inbox/");
}

function openAdvanced() {
  router.navigate("/settings/advanced/");
}
</script>

<style scoped>
.app-page__fab {
  position: absolute;
  inset-inline-end: 16px;
  bottom: calc(16px + var(--app-bottom-inset));
  z-index: 10;
  transition: bottom var(--md-sys-motion-spring-default-spatial-duration)
    var(--md-sys-motion-spring-default-spatial);
}
</style>
