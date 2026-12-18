<template>
  <AppPage :title="t('tabs.channels')" :subtitle="app?.name" name="channels">
    <NoAppState v-if="!app" :text="t('channels.empty')" />
  </AppPage>
</template>

<script setup lang="ts">
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const { t } = useI18n();
const { app } = useWorkspace();
</script>
