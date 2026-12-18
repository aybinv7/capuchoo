<template>
  <AppPage :title="t('tabs.builds')" :subtitle="app?.name" name="builds">
    <NoAppState v-if="!app" :text="t('builds.empty')" />
  </AppPage>
</template>

<script setup lang="ts">
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const { t } = useI18n();
const { app } = useWorkspace();
</script>
