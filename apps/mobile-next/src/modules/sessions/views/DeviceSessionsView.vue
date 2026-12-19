<template>
  <AppPage :title="t('sessions.device.title')" :subtitle="deviceName" name="device-sessions" back>
    <BrandPullToRefresh :refresh="sessions.refresh" :label="t('sessions.refresh')" />
    <p
      v-if="sessions.error.value && sessions.sessions.value.length > 0"
      class="type-body-small m-0 px-6 pb-2 text-rec"
      role="status"
    >
      {{ sessions.error.value }}
    </p>
    <M3List
      v-if="sessions.sessions.value.length > 0"
      class="pb-24"
      :label="t('sessions.device.title')"
    >
      <SessionRow
        v-for="session in sessions.sessions.value"
        :key="session.id"
        :session="session"
        @open="props.f7router.navigate(`/sessions/${session.id}/`)"
      />
    </M3List>
    <ListSkeleton
      v-else-if="!sessions.loaded.value || sessions.loading.value"
      :label="t('sessions.loading')"
    />
    <EmptyState
      v-else
      shape="flower"
      :headline="t('sessions.device.none')"
      :text="sessions.error.value ?? t('sessions.device.noneText')"
    >
      <template #icon><i-ms-videocam-off-outline-rounded class="size-10" /></template>
    </EmptyState>
  </AppPage>
</template>

<script setup lang="ts">
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import type { Router } from "framework7/types";
import SessionRow from "@/shared/components/sessions/SessionRow.vue";
import { useDeviceSessions } from "@/shared/insights/useDeviceSessions";
import ListSkeleton from "@/shared/components/skeleton/ListSkeleton.vue";

/**
 * Every session of one phone, pushed from its device page: the Sessions list narrowed to that
 * device and fetched for it from the server, so back returns to the device it came from.
 */
const props = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t } = useI18n();
const deviceUuid = String(props.f7route.params.device);
const deviceName = String((props.f7route.query as { label?: string }).label ?? "");
const sessions = useDeviceSessions(deviceUuid);
</script>
