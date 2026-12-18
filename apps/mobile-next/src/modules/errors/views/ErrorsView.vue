<template>
  <AppPage :title="t('tabs.errors')" :subtitle="app?.name" name="errors">
    <NoAppState v-if="!app" :text="t('errors.empty')" />
  </AppPage>
</template>

<script setup lang="ts">
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const { t } = useI18n();
const { app } = useWorkspace();
</script>
