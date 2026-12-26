<template>
  <AppPage :title="t('tabs.overview')" :subtitle="app?.name" name="overview">
    <template v-if="app" #actions>
      <M3IconButton :label="t('share.links.new')" @click="share">
        <i-ms-share-outline-rounded />
      </M3IconButton>
      <M3IconButton
        :label="t('appSettings.title')"
        @click="props.f7router.navigate('/app-settings/')"
      >
        <i-ms-tune-rounded />
      </M3IconButton>
    </template>
    <NoAppState v-if="!app" :text="t('overview.empty')" />
    <template v-else>
      <BrandPullToRefresh :refresh="overview.refresh" :label="t('overview.refresh')" />

      <DetailSkeleton v-if="!overview.loaded.value" :label="t('overview.loading')" />
      <div v-else class="flex flex-col gap-2 pb-24">
        <template v-if="delivery || recording">
          <SectionHeader
            :title="t('overview.pulse', { days: delivery?.days ?? recording?.days ?? 30 })"
          />
          <div class="grid grid-cols-2 gap-2 px-4">
            <StatTile
              v-if="delivery"
              :label="t('overview.tiles.active')"
              :value="count(delivery.active_24h)"
              :hint="t('overview.tiles.devices', { devices: count(delivery.devices) })"
              clickable
              @open="props.f7router.navigate('/devices/?active=1')"
            />
            <StatTile
              v-if="delivery"
              :label="t('overview.tiles.success')"
              :value="formatPercent(delivery.success_rate, locale)"
              :hint="
                t('overview.tiles.installs', {
                  installs: count(delivery.installs),
                  failures: count(delivery.failures),
                })
              "
              :tone="
                delivery.failures > 0 && (delivery.success_rate ?? 1) < 0.9 ? 'warning' : 'neutral'
              "
              clickable
              @open="openInstalls(delivery.failures)"
            />
            <StatTile
              v-if="recording"
              :label="t('overview.tiles.sessions')"
              :value="count(recording.sessions)"
              :hint="t('overview.tiles.devices', { devices: count(recording.devices) })"
              clickable
              @open="openSessions('all')"
            />
            <StatTile
              v-if="recording"
              :label="t('overview.tiles.errorRate')"
              :value="formatPercent(recording.error_rate, locale)"
              :hint="t('overview.tiles.errorSessions', { count: count(recording.error_sessions) })"
              :tone="(recording.error_rate ?? 0) >= 0.05 ? 'rec' : 'neutral'"
              clickable
              @open="openSessions('errors')"
            />
          </div>
        </template>

        <template v-if="recording">
          <div class="flex flex-wrap gap-2 px-4 pt-1">
            <M3Chip
              kind="assist"
              v-if="access.allows('developer')"
              :label="
                t('overview.issues', {
                  open: recording.issues_open,
                  regressed: recording.issues_regressed,
                })
              "
              @click="show('errors')"
            >
              <template #icon><i-ms-bug-report-outline-rounded /></template>
            </M3Chip>
            <M3Chip
              kind="assist"
              :label="t('overview.reports', { count: recording.reports }, recording.reports)"
              @click="openSessions('reports')"
            >
              <template #icon><i-ms-feedback-outline-rounded /></template>
            </M3Chip>
            <M3Chip
              kind="assist"
              v-if="recording.live_now > 0"
              :label="t('overview.live', { count: recording.live_now }, recording.live_now)"
              @click="openSessions('all')"
            >
              <template #icon><i-ms-radio-button-checked-rounded class="text-live" /></template>
            </M3Chip>
          </div>

          <M3Card
            v-if="overview.days.value.length > 0"
            variant="filled"
            class="bevel mx-4 mt-2 p-4"
          >
            <DailyBars :days="overview.days.value" />
          </M3Card>
        </template>

        <SectionHeader :title="t('overview.fleet.title')" />
        <M3Card v-if="overview.adoption.value.length > 0" variant="filled" class="bevel mx-4 p-4">
          <FleetAdoption :slices="overview.adoption.value" @open="openVersion" />
        </M3Card>
        <M3List variant="segmented" inset :label="t('overview.fleet.title')">
          <M3ListItem
            clickable
            :headline="t('overview.fleet.devices')"
            :supporting="
              delivery
                ? t('overview.tiles.devices', { devices: count(delivery.devices) })
                : undefined
            "
            @click="props.f7router.navigate('/devices/')"
          >
            <template #leading><i-ms-devices-rounded /></template>
            <template #trailing><i-ms-chevron-right-rounded class="rtl:-scale-x-100" /></template>
          </M3ListItem>
          <M3ListItem
            clickable
            :headline="t('overview.fleet.activity')"
            :supporting="t('overview.fleet.activityHint')"
            @click="props.f7router.navigate('/devices/activity/')"
          >
            <template #leading><i-ms-history-rounded /></template>
            <template #trailing><i-ms-chevron-right-rounded class="rtl:-scale-x-100" /></template>
          </M3ListItem>
        </M3List>

        <template v-if="overview.channels.value.length > 0">
          <SectionHeader :title="t('overview.fleet.channels')" />
          <ChannelHealth
            :channels="overview.channels.value"
            :openable="access.allows('developer')"
            @open="props.f7router.navigate(`/channels/${$event}/`)"
          />
        </template>

        <template v-if="overview.versions.value.length > 0">
          <SectionHeader :title="t('overview.versions.title')" />
          <VersionQuality :versions="overview.versions.value" @open="openSessions('all', $event)" />
        </template>

        <EmptyState
          v-if="!recording && !delivery"
          shape="pentagon"
          :headline="t('overview.nothing.headline')"
          :text="overview.syncing.value ? t('overview.loading') : t('overview.nothing.text')"
        >
          <template #icon><i-ms-monitoring-rounded class="size-10" /></template>
        </EmptyState>
      </div>
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import DetailSkeleton from "@/shared/components/skeleton/DetailSkeleton.vue";
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import { useAccess } from "@/shared/access/useAccess";
import StatTile from "@/shared/components/catalog/StatTile.vue";
import { useActiveTab } from "@/shared/composables/navigation/useActiveTab";
import { sessionFilter, type SessionFilter } from "@/shared/insights/sessionFilter";
import { appShare } from "@/shared/sharing/appShare";
import { formatCount, formatPercent } from "@/shared/utils/format/format";
import type { Router } from "framework7/types";
import ChannelHealth from "../components/ChannelHealth.vue";
import DailyBars from "../components/DailyBars.vue";
import FleetAdoption from "../components/FleetAdoption.vue";
import VersionQuality from "../components/VersionQuality.vue";
import { useOverview } from "../composables/useOverview";

const props = defineProps<{ f7router: Router.Router }>();
const { t, locale } = useI18n();
const overview = useOverview();
const access = useAccess();
const { show } = useActiveTab();
const app = overview.app;
const recording = overview.recording;
const delivery = overview.delivery;

function share(): void {
  if (app.value)
    appShare.open({ accountId: app.value.accountId, appId: app.value.id, nativeId: null });
}

function openSessions(filter: SessionFilter, version: string | null = null): void {
  sessionFilter.request(filter, version);
  show("sessions");
}

function openInstalls(failures: number): void {
  const kind = failures > 0 ? "failed" : "delivered";
  props.f7router.navigate(`/devices/activity/?show=${kind}`);
}

function openVersion(version: string): void {
  props.f7router.navigate(`/devices/?${new URLSearchParams({ version }).toString()}`);
}

function count(value: number): string {
  return formatCount(value, locale.value);
}
</script>
