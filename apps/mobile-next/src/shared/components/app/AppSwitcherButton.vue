<template>
  <button
    v-if="signedIn"
    v-ripple
    type="button"
    class="app-switcher-button inline-flex shrink-0 items-center justify-center gap-0.5 text-on-surface-variant"
    :aria-label="label"
    aria-haspopup="dialog"
    :aria-expanded="switcher.open.value"
    @click="switcher.show"
  >
    <MonogramTile v-if="app" :name="app.name" :image="app.iconUrl" size="s" />
    <span
      v-else
      class="bevel flex size-8 items-center justify-center rounded-[10px] bg-surface-container-highest"
    >
      <i-ms-apps-rounded class="size-5" />
    </span>
    <i-ms-expand-more-rounded class="size-5" />
  </button>
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";
import MonogramTile from "@/shared/components/identity/MonogramTile.vue";
import { useSession } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/**
 * The app in context, beside the menu button of every section: its face says at a glance whose
 * builds, channels or sessions are on screen, and a tap opens the sheet to choose another. Before
 * an app is chosen it shows the apps glyph; with no server there is nothing to choose, so nothing
 * is drawn.
 */
const { t } = useI18n();
const { app } = useWorkspace();
const switcher = useAppSwitcher();
const session = useSession();

const signedIn = computed(() => session.accounts.value.length > 0);
const label = computed(() =>
  app.value ? t("appSwitcher.current", { name: app.value.name }) : t("appSwitcher.choose"),
);
</script>

<style scoped>
.app-switcher-button {
  height: 48px;
  min-width: 48px;
  padding: 0 4px;
  border: 0;
  border-radius: 16px;
  background: none;
  font: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
</style>
