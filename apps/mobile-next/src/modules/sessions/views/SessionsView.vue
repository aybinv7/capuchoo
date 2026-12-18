<template>
  <AppPage :title="t('tabs.sessions')" :subtitle="app?.name" name="sessions">
    <template v-if="app" #bottom>
      <M3Tabs v-model="list.filter.value" variant="secondary" :label="t('sessions.filter')">
        <M3Tab value="all" :label="t('sessions.filters.all')" />
        <M3Tab value="errors" :label="t('sessions.filters.errors')" />
        <M3Tab value="reports" :label="t('sessions.filters.reports')" />
      </M3Tabs>
    </template>

    <NoAppState v-if="!app" :text="t('sessions.empty')" />
    <template v-else>
      <M3PullToRefresh :refresh="list.refresh" :label="t('sessions.refresh')" />
      <M3List v-if="list.sessions.value.length > 0" class="pb-24" :label="t('tabs.sessions')">
        <SessionRow
          v-for="session in list.sessions.value"
          :key="session.id"
          :session="session"
          @open="f7router.navigate(`/sessions/${session.id}/`)"
        />
      </M3List>
      <div v-else-if="!list.loaded.value || list.syncing.value" class="flex justify-center py-16">
        <M3LoadingIndicator :label="t('sessions.loading')" />
      </div>
      <EmptyState
        v-else
        shape="flower"
        :headline="t(`sessions.none.${list.filter.value}.headline`)"
        :text="t(`sessions.none.${list.filter.value}.text`)"
      >
        <template #icon><i-ms-videocam-off-outline-rounded class="size-10" /></template>
      </EmptyState>
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import SessionRow from "../components/SessionRow.vue";
import { useSessionList } from "../composables/useSessionList";

const { f7router } = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t } = useI18n();
const list = useSessionList();
const app = list.app;
</script>
