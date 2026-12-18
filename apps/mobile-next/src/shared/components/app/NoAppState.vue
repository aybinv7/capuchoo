<template>
  <EmptyState shape="clover4Leaf" :headline="t('workspace.none.headline')" :text="props.text">
    <template #icon><i-ms-apps-rounded class="size-10" /></template>
    <M3Button variant="filled" size="m" @click="drawer.show">
      <template #icon><i-ms-menu-rounded /></template>
      {{ t("workspace.none.action") }}
    </M3Button>
  </EmptyState>
</template>

<script setup lang="ts">
/**
 * What a section shows before an app is chosen: the drawer is where apps live, so its one action
 * opens it. Each section says in its own words what it will hold once there is an app.
 */
const props = defineProps<{ text: string }>();
const { t } = useI18n();
const drawer = useDrawer();
</script>
