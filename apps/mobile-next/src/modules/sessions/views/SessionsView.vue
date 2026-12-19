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
      <BrandPullToRefresh :refresh="list.refresh" :label="t('sessions.refresh')" />
      <SessionRefine
        class="pt-3"
        :facets="list.facets.value"
        :refine="list.refine.value"
        @update="list.refine.value = $event"
      />
      <M3List v-if="list.sessions.value.length > 0" class="pb-24" :label="t('tabs.sessions')">
        <SessionRow
          v-for="session in list.sessions.value"
          :key="session.id"
          :session="session"
          @open="f7router.navigate(`/sessions/${session.id}/`)"
        />
      </M3List>
      <ListSkeleton
        v-else-if="!list.loaded.value || list.syncing.value"
        :label="t('sessions.loading')"
      />
      <EmptyState
        v-else-if="list.refined.value"
        shape="flower"
        :headline="t('sessions.refine.none')"
        :text="t('sessions.refine.noneText')"
      >
        <template #icon><i-ms-filter-alt-off-outline-rounded class="size-10" /></template>
        <M3Button variant="tonal" size="s" @click="list.clearRefine">
          {{ t("sessions.refine.clear") }}
        </M3Button>
      </EmptyState>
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
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import type { Router } from "framework7/types";
import SessionRow from "@/shared/components/sessions/SessionRow.vue";
import ListSkeleton from "@/shared/components/skeleton/ListSkeleton.vue";
import SessionRefine from "../components/SessionRefine.vue";
import { useSessionList } from "../composables/useSessionList";

const { f7router } = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t } = useI18n();
const list = useSessionList();
const app = list.app;
</script>
