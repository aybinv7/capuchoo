<template>
  <AppPage :title="t('tabs.errors')" :subtitle="app?.name" name="errors">
    <template v-if="app" #bottom>
      <M3Tabs v-model="list.filter.value" variant="secondary" :label="t('errors.filter')">
        <M3Tab value="unresolved" :label="t('errors.unresolved')" />
        <M3Tab value="resolved" :label="t('errors.resolvedTab')" />
      </M3Tabs>
    </template>

    <NoAppState v-if="!app" :text="t('errors.empty')" />
    <template v-else>
      <BrandPullToRefresh :refresh="list.refresh" :label="t('errors.refresh')" />
      <M3List v-if="list.issues.value.length > 0" class="pb-24" :label="t('tabs.errors')">
        <IssueRow
          v-for="issue in list.issues.value"
          :key="issue.id"
          :issue="issue"
          @open="f7router.navigate(`/errors/${issue.id}/`)"
        />
      </M3List>
      <div v-else-if="!list.loaded.value || list.syncing.value" class="flex justify-center py-16">
        <M3LoadingIndicator :label="t('errors.loading')" />
      </div>
      <EmptyState
        v-else
        :shape="list.filter.value === 'unresolved' ? 'sunny' : 'circle'"
        :headline="t(`errors.none.${list.filter.value}.headline`)"
        :text="t(`errors.none.${list.filter.value}.text`)"
      >
        <template #icon><i-ms-verified-outline-rounded class="size-10" /></template>
      </EmptyState>
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import type { Router } from "framework7/types";
import IssueRow from "../components/IssueRow.vue";
import { useIssueList } from "../composables/useIssueList";

const { f7router } = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t } = useI18n();
const list = useIssueList();
const app = list.app;
</script>
