<template>
  <AppPage :title="t('tabs.sessions')" :subtitle="app?.name" name="sessions">
    <NoAppState v-if="!app" :text="t('sessions.empty')" />
  </AppPage>
</template>

<script setup lang="ts">
import { useWorkspace } from "@/shared/workspace/useWorkspace";

const { t } = useI18n();
const { app } = useWorkspace();
</script>
