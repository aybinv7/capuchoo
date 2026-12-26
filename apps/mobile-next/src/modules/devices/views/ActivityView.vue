<template>
  <AppPage :title="t('devices.activity.title')" :subtitle="app?.name" name="device-activity" back>
    <BrandPullToRefresh :refresh="feed.refresh" :label="t('devices.refresh')" />
    <div class="flex flex-col gap-3 pb-10">
      <div class="flex gap-2 overflow-x-auto px-4" data-no-drawer-swipe>
        <M3Chip
          v-for="filter in ACTIVITY_FILTERS"
          :key="filter"
          kind="filter"
          :label="chipLabel(filter)"
          :selected="feed.filter.value === filter"
          @update:selected="feed.filter.value = filter"
        />
      </div>
      <FetchNotice :loading="feed.loading.value" :error="feed.error.value" />

      <M3List
        v-if="feed.events.value.length > 0"
        variant="segmented"
        inset
        :label="t('devices.activity.title')"
      >
        <DeviceEventRow
          v-for="event in feed.events.value"
          :key="event.id"
          :event="event"
          clickable
          @open="props.f7router.navigate(`/devices/${$event}/`)"
        />
      </M3List>
      <EmptyState
        v-else-if="feed.loaded.value && !feed.loading.value"
        shape="softBurst"
        :headline="t('devices.activity.empty.headline')"
        :text="t('devices.activity.empty.text')"
      >
        <template #icon><i-ms-history-rounded class="size-10" /></template>
      </EmptyState>
    </div>
  </AppPage>
</template>

<script setup lang="ts">
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import type { Router } from "framework7/types";
import EmptyState from "@/shared/components/layout/EmptyState.vue";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import DeviceEventRow from "../components/DeviceEventRow.vue";
import FetchNotice from "../components/FetchNotice.vue";
import {
  ACTIVITY_FILTERS,
  isActivityFilter,
  useActivityFeed,
  type ActivityFilter,
} from "../composables/useActivityFeed";

/** What every device did lately; `?show=failed` opens it on one kind. */
const props = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t } = useI18n();
const { app } = useWorkspace();
const asked = props.f7route.query.show;
const feed = useActivityFeed(isActivityFilter(asked) ? asked : "all");

function chipLabel(filter: ActivityFilter): string {
  const name = t(`devices.filter.${filter}`);
  const count = feed.counts.value[filter];
  return count ? `${name} ${count}` : name;
}
</script>
