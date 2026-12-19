<template>
  <AppPage
    :title="app?.name ?? t('appSettings.title')"
    :subtitle="t('appSettings.title')"
    name="app-settings"
    back
    :heading="false"
  >
    <div v-if="app" class="flex flex-col gap-5 px-4 pt-2 pb-10">
      <header class="flex items-center gap-4" data-page-title>
        <img
          v-if="summary.row.value?.icon_url"
          :src="summary.row.value.icon_url"
          alt=""
          class="size-16 shrink-0 rounded-xl object-cover"
          decoding="async"
        />
        <M3Shape
          v-else
          shape="cookie9Sided"
          class="size-16 shrink-0 bg-select-container text-on-select-container"
        >
          <span class="type-headline-small" aria-hidden="true">{{ app.name.charAt(0) }}</span>
        </M3Shape>
        <div class="flex min-w-0 flex-col gap-1">
          <h1 class="type-headline-small m-0 truncate text-on-surface">{{ app.name }}</h1>
          <span class="mono type-label-medium truncate text-on-surface-variant" dir="ltr">
            {{ app.bundleId }}
          </span>
          <span class="type-label-medium text-on-surface-variant">
            {{ t("appSettings.yourRole", { role: t(`roles.${app.role}`) }) }}
          </span>
        </div>
      </header>

      <M3List variant="segmented">
        <M3ListItem
          clickable
          :headline="t('recording.title')"
          :supporting="t('appSettings.recordingAbout')"
          @click="props.f7router.navigate('/app-settings/recording/')"
        >
          <template #leading><i-ms-fiber-smart-record-outline-rounded /></template>
          <template #trailing><i-ms-chevron-right-rounded class="rtl:-scale-x-100" /></template>
        </M3ListItem>
        <M3ListItem
          clickable
          :headline="t('devices.title')"
          :supporting="
            t('overview.tiles.devices', { devices: count(summary.row.value?.device_count ?? 0) })
          "
          @click="props.f7router.navigate('/devices/')"
        >
          <template #leading><i-ms-devices-rounded /></template>
          <template #trailing><i-ms-chevron-right-rounded class="rtl:-scale-x-100" /></template>
        </M3ListItem>
      </M3List>

      <FactList :facts="facts" />

      <p class="type-body-small m-0 px-2 text-on-surface-variant">
        {{ t("appSettings.dashboardOnly") }}
      </p>
    </div>
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import FactList, { type Fact } from "@/shared/components/layout/FactList.vue";
import { formatCount } from "@/shared/utils/format/format";
import { useAppSummary } from "../composables/useAppSummary";

const props = defineProps<{ f7router: Router.Router }>();
const { t, locale } = useI18n();
const summary = useAppSummary();
const app = summary.app;

function count(value: number): string {
  return formatCount(value, locale.value);
}

const facts = computed<Fact[]>(() => {
  const row = summary.row.value;
  const current = app.value;
  if (!current) return [];
  const list: (Fact | null)[] = [
    summary.host.value
      ? { key: "server", title: t("appSettings.server"), value: summary.host.value, mono: true }
      : null,
    row ? { key: "platform", title: t("appSettings.platform"), value: row.platform } : null,
    { key: "prod", title: t("appSettings.prodRole"), value: t(`roles.${current.prodRole}`) },
    row
      ? { key: "channels", title: t("appSettings.channels"), value: count(row.channel_count) }
      : null,
    row
      ? {
          key: "releases",
          title: t("appSettings.releases"),
          value: t("appSettings.releasesValue", {
            natives: count(row.native_count),
            bundles: count(row.bundle_count),
          }),
        }
      : null,
  ];
  return list.filter((fact): fact is Fact => fact !== null);
});
</script>
