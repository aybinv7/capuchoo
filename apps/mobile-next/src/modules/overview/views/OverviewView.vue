<template>
  <AppPage :title="t('tabs.overview')" :subtitle="app?.name" name="overview">
    <NoAppState v-if="!app" :text="t('overview.empty')" />
  </AppPage>
</template>

<script setup lang="ts">
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const { t } = useI18n();
const { app } = useWorkspace();
</script>
