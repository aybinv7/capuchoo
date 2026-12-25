<template>
  <F7Page ref="page" :name="props.name" class="app-page" @page:beforeout="leave">
    <template v-if="props.back && !props.immersive">
      <PageBar
        ref="bar"
        :title="props.title"
        :subtitle="props.subtitle"
        :raised="pageBar.raised.value"
        :revealed="pageBar.revealed.value"
      >
        <template #navigation>
          <M3IconButton :label="t('shell.back')" @click="goBack">
            <i-ms-arrow-back-rounded class="rtl:-scale-x-100" />
          </M3IconButton>
        </template>
        <template #actions>
          <RoleMarker
            v-if="access.overridden.value"
            :role="access.role.value"
            @open="openAdvanced"
          />
          <slot name="actions" />
        </template>
      </PageBar>
      <div v-if="props.heading !== false" class="px-6 pt-1 pb-4" data-page-title>
        <h1 class="type-headline-medium m-0 break-words text-on-surface">{{ props.title }}</h1>
        <p v-if="props.subtitle" class="type-body-medium m-0 text-on-surface-variant">
          {{ props.subtitle }}
        </p>
      </div>
    </template>
    <M3TopAppBar
      v-if="!props.back && !props.immersive"
      :title="props.title"
      :subtitle="props.subtitle"
      :variant="props.variant ?? 'medium'"
      :scroll-behavior="props.scrollBehavior ?? SCROLL_BEHAVIOR.topAppBar"
    >
      <template #navigation>
        <M3IconButton :label="t('shell.openMenu')" @click="drawer.show">
          <i-ms-menu-rounded />
        </M3IconButton>
        <AppSwitcherButton />
      </template>
      <template #actions>
        <RoleMarker v-if="access.overridden.value" :role="access.role.value" @open="openAdvanced" />
        <slot name="actions" />
        <M3IconButton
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
      <div v-if="$slots.fab" class="app-page__fab">
        <slot name="fab" :extended="pageBar.extended.value" />
      </div>
      <slot name="fixed" />
    </template>
  </F7Page>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from "vue";
import { useHideOnScroll, useM3eConfig } from "@cavulsqa/m3e-vue";
import { SCROLL_BEHAVIOR, type ScrollBehaviorConfig } from "@/app/scroll.config";
import { useAccess } from "@/shared/access/useAccess";
import { inboxBadge } from "@/shared/inbox/inboxBadge";
import AppSwitcherButton from "../app/AppSwitcherButton.vue";
import PageBar from "./PageBar.vue";
import { usePageBar } from "./usePageBar";

/**
 * Every routed screen is an `AppPage`: the Framework7 page (lifecycle, transitions, the scroller)
 * with its bar. A section root gets the medium flexible M3 bar, the drawer's menu button, the face
 * of the app in context that switches to another, and the inbox bell. A pushed page (`back`) gets `PageBar` - back and its actions as round chrome
 * buttons, pinned - over a large title in the content that the bar takes over once it scrolls
 * away; a page with a hero of its own passes `heading: false` and marks the hero
 * `data-page-title`. A pushed page hides the navigation bar for as long as it is mounted. While a local role override is active,
 * every bar carries the marker that says so.
 *
 * An `immersive` page has no bar at all: its content runs under the status bar and brings its own
 * way back, for a screen whose subject is a picture - the session replay.
 *
 * Slots: `actions` (trailing icon buttons), `bottom` (tabs or a filter pinned under the bar),
 * default (the content), `fab` (given `extended`, for an extended FAB to collapse on scroll),
 * `fixed` (anything else outside the scroller).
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
  /** A pushed page's large title; `false` when the page names itself with a hero. */
  heading?: boolean;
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

const { overlays } = useM3eConfig();
if (props.back) useHiddenNavigation();

const content = shallowRef<HTMLElement | null>(null);
const bar = useTemplateRef<ComponentPublicInstance>("bar");
const pageBar = usePageBar(
  content,
  computed(() => (bar.value?.$el as HTMLElement | undefined) ?? null),
);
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

/** The back button asks the overlay stack first, like Android back: a sheet, or a guard on unsaved work. */
function goBack() {
  if (overlays.closeTop()) return;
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
