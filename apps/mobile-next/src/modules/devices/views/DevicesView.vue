<template>
  <AppPage :title="t('devices.title')" :subtitle="app?.name" name="devices" back>
    <BrandPullToRefresh :refresh="list.refresh" :label="t('devices.refresh')" />
    <div class="flex flex-col gap-3 pb-10">
      <div class="px-4">
        <M3SearchBar
          v-model="list.term.value"
          :placeholder="t('devices.search')"
          :clear-label="t('devices.clear')"
        >
          <template #leading><i-ms-search-rounded /></template>
        </M3SearchBar>
      </div>
      <DeviceRefine :refine="list.refine.value" @update="list.refine.value = $event" />
      <FetchNotice :loading="list.loading.value" :error="list.error.value" />

      <p v-if="countLine" class="type-label-medium m-0 px-6 text-on-surface-variant">
        {{ countLine }}
      </p>

      <M3List
        v-if="list.devices.value.length > 0"
        variant="segmented"
        inset
        :label="t('devices.title')"
      >
        <DeviceRow
          v-for="device in list.devices.value"
          :key="device.id"
          :device="device"
          :now="now"
          @open="props.f7router.navigate(`/devices/${$event}/`)"
        />
      </M3List>
      <EmptyState
        v-else-if="list.loaded.value && !list.loading.value"
        shape="cookie6Sided"
        :headline="t(`devices.${nothing}.headline`)"
        :text="t(`devices.${nothing}.text`)"
      >
        <template #icon><i-ms-devices-rounded class="size-10" /></template>
        <M3Button v-if="list.refined.value" variant="tonal" size="s" @click="list.clearRefine">
          {{ t("devices.refine.clear") }}
        </M3Button>
      </EmptyState>
    </div>
  </AppPage>
</template>

<script setup lang="ts">
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import type { Router } from "framework7/types";
import EmptyState from "@/shared/components/layout/EmptyState.vue";
import { formatCount } from "@/shared/utils/format/format";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import DeviceRefine from "../components/DeviceRefine.vue";
import DeviceRow from "../components/DeviceRow.vue";
import FetchNotice from "../components/FetchNotice.vue";
import { useDeviceList } from "../composables/useDeviceList";
import { refineFromQuery } from "../utils/deviceRefine";

/** The app's fleet, searched and narrowed; another screen may open it already narrowed. */
const props = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t, locale } = useI18n();
const { app } = useWorkspace();
const list = useDeviceList(refineFromQuery(props.f7route.query));
const now = Date.now();

const nothing = computed(() => {
  if (list.term.value) return "noMatch";
  return list.refined.value ? "refine.none" : "empty";
});
const countLine = computed(() => {
  const shown = list.devices.value.length;
  const total = list.total.value;
  if (shown === 0) return "";
  if (list.term.value || total === null || total <= shown)
    return t("devices.count", { count: formatCount(shown, locale.value) }, shown);
  return t("devices.countOf", {
    shown: formatCount(shown, locale.value),
    total: formatCount(total, locale.value),
  });
});
</script>
