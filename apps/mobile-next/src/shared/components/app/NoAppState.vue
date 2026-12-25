<template>
  <EmptyState
    v-if="signedIn"
    shape="clover4Leaf"
    :headline="t('workspace.none.headline')"
    :text="props.text"
  >
    <template #icon><i-ms-apps-rounded class="size-10" /></template>
    <M3Button variant="filled" size="m" @click="switcher.show">
      <template #icon><i-ms-apps-rounded /></template>
      {{ t("workspace.none.action") }}
    </M3Button>
  </EmptyState>
  <EmptyState
    v-else
    shape="cookie6Sided"
    :headline="t('workspace.signedOut.headline')"
    :text="t('workspace.signedOut.text')"
  >
    <template #icon><i-ms-dns-outline-rounded class="size-10" /></template>
    <M3Button variant="filled" size="m" @click="addServer">
      <template #icon><i-ms-add-rounded /></template>
      {{ t("workspace.signedOut.action") }}
    </M3Button>
  </EmptyState>
</template>

<script setup lang="ts">
import { useSession } from "@/shared/session/useSession";

/**
 * What a section shows before it has an app: with no server yet, the way to add one; otherwise the
 * sheet to choose one from. Each section says in its own words what it will hold.
 */
const props = defineProps<{ text: string }>();
const { t } = useI18n();
const switcher = useAppSwitcher();
const session = useSession();
const { active, open } = useActiveTab();
const signedIn = computed(() => session.accounts.value.length > 0);

function addServer() {
  open(active.value, "/accounts/sign-in/");
}
</script>
