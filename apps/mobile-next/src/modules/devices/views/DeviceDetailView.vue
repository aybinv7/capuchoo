<template>
  <AppPage :title="label" :subtitle="app?.name" name="device" back :heading="false">
    <template #actions>
      <M3IconButton :label="t('devices.copyId')" @click="copyId">
        <i-ms-content-copy-outline-rounded />
      </M3IconButton>
    </template>
    <BrandPullToRefresh :refresh="detail.refresh" :label="t('devices.refresh')" />

    <div class="flex flex-col gap-5 px-4 pt-2 pb-10">
      <header v-if="device" class="flex items-center gap-4" data-page-title>
        <M3Shape
          shape="cookie9Sided"
          class="size-16 shrink-0"
          :class="
            active
              ? 'bg-live-container text-on-live-container'
              : 'bg-surface-container-highest text-on-surface'
          "
        >
          <i-ms-android-rounded v-if="device.platform === 'android'" class="size-8" />
          <i-ms-phone-android-outline-rounded
            v-else-if="device.platform === 'ios'"
            class="size-8"
          />
          <i-ms-language-rounded v-else class="size-8" />
        </M3Shape>
        <div class="flex min-w-0 flex-col gap-1">
          <h1 class="type-headline-small m-0 truncate text-on-surface">{{ label }}</h1>
          <span class="type-body-medium truncate text-on-surface-variant">{{ hardware }}</span>
          <span class="flex flex-wrap items-center gap-2">
            <span
              class="mono type-label-medium rounded-xs bg-surface-container-highest px-1.5 text-on-surface"
              dir="ltr"
            >
              {{ device.version_name ?? t("devices.builtin") }}
            </span>
            <span v-if="device.channel_name" class="type-label-medium text-on-surface-variant">
              {{ device.channel_name }}
            </span>
            <span
              class="type-label-medium"
              :class="active ? 'text-live' : 'text-on-surface-variant'"
            >
              {{ t("devices.seen", { when: formatRelative(device.last_seen_at, locale) }) }}
            </span>
          </span>
        </div>
      </header>

      <FetchNotice :loading="detail.loading.value" :error="detail.error.value" />

      <section v-if="detail.summary.value" class="flex flex-col gap-2">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">
          {{ t("devices.summary.title", { days: detail.summary.value.days }) }}
        </h2>
        <DeviceSummaryTiles :summary="detail.summary.value" />
        <p
          v-if="detail.summary.value.last_failure"
          class="type-body-small m-0 rounded-lg bg-rec-container px-3 py-2 text-on-rec-container"
        >
          {{
            t("devices.summary.lastFailure", {
              action: detail.summary.value.last_failure.action,
              when: formatRelative(detail.summary.value.last_failure.at, locale),
            })
          }}
          <span v-if="detail.summary.value.last_failure.error" class="mono block pt-1" dir="ltr">
            {{ detail.summary.value.last_failure.error }}
          </span>
        </p>
      </section>

      <section v-if="person" class="flex flex-col gap-2">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">{{ t("person.title") }}</h2>
        <PersonCard :owner="detail.owner.value" />
      </section>

      <section v-if="attached.length > 0" class="flex flex-col gap-2">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">
          {{ t("devices.attributes") }}
        </h2>
        <FactList :facts="attached" />
      </section>

      <section class="flex flex-col gap-2">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">
          {{ t("devices.sessions.title") }}
        </h2>
        <M3List
          v-if="sessions.sessions.value.length > 0"
          variant="segmented"
          :label="t('devices.sessions.title')"
        >
          <SessionRow
            v-for="session in sessions.sessions.value"
            :key="session.id"
            :session="session"
            @open="props.f7router.navigate(`/sessions/${session.id}/`)"
          />
          <M3ListItem
            clickable
            :headline="t('devices.sessions.all')"
            @click="props.f7router.navigate(allSessionsPath)"
          >
            <template #leading><i-ms-video-library-outline-rounded /></template>
            <template #trailing><i-ms-chevron-right-rounded class="rtl:-scale-x-100" /></template>
          </M3ListItem>
        </M3List>
        <div v-else-if="sessions.loading.value" class="flex flex-col gap-2" aria-hidden="true">
          <M3SkeletonBlock v-for="index in 3" :key="index" height="72px" />
        </div>
        <p v-else class="type-body-medium m-0 px-2 text-on-surface-variant">
          {{ sessions.error.value ?? t("devices.sessions.none") }}
        </p>
      </section>

      <section v-if="facts.length > 0" class="flex flex-col gap-2">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">{{ t("devices.facts") }}</h2>
        <FactList :facts="facts" />
      </section>

      <section class="flex flex-col gap-2">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">
          {{ t("devices.timeline") }}
        </h2>
        <M3List
          v-if="detail.events.value.length > 0"
          variant="segmented"
          :label="t('devices.timeline')"
        >
          <DeviceEventRow v-for="event in detail.events.value" :key="event.id" :event="event" />
        </M3List>
        <p
          v-else-if="!detail.loading.value"
          class="type-body-medium m-0 px-2 text-on-surface-variant"
        >
          {{ t("devices.noEvents") }}
        </p>
      </section>
    </div>
  </AppPage>
</template>

<script setup lang="ts">
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import { modelLabel } from "@capuchoo/core";
import type { Router } from "framework7/types";
import { deviceLabel } from "@/domains/fleet/fleet.mappers";
import PersonCard from "@/shared/components/identity/PersonCard.vue";
import FactList, { type Fact } from "@/shared/components/layout/FactList.vue";
import SessionRow from "@/shared/components/sessions/SessionRow.vue";
import { useDeviceSessions } from "@/shared/insights/useDeviceSessions";
import { attributeFacts } from "@/shared/utils/device/attributeFacts";
import { ownedDeviceLabel } from "@/shared/utils/device/deviceOwner";
import { formatRelative } from "@/shared/utils/format/format";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import DeviceEventRow from "../components/DeviceEventRow.vue";
import DeviceSummaryTiles from "../components/DeviceSummaryTiles.vue";
import FetchNotice from "../components/FetchNotice.vue";
import { useDeviceDetail } from "../composables/useDeviceDetail";

const ACTIVE_MS = 86_400_000;

const props = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t, locale } = useI18n();
const { app } = useWorkspace();
const snackbar = useSnackbar();
const { copy } = useClipboard({ legacy: true });
const detail = useDeviceDetail(String(props.f7route.params.id));
const device = detail.device;
const deviceUuid = String(props.f7route.params.id);
const sessions = useDeviceSessions(deviceUuid, 3);
const allSessionsPath = computed(() => {
  const query = new URLSearchParams({ label: ownedDeviceLabel(person.value, label.value) });
  return `/sessions/device/${deviceUuid}/?${query.toString()}`;
});

const person = computed(() => detail.owner.value.name ?? detail.owner.value.email);
const attached = computed(() => attributeFacts(detail.attributes.value));
const label = computed(() => (device.value ? deviceLabel(device.value) : t("devices.device")));
const active = computed(
  () => !!device.value && Date.now() - Date.parse(device.value.last_seen_at) < ACTIVE_MS,
);
const system = computed(() =>
  [t(`devices.platform.${device.value?.platform ?? "web"}`), device.value?.version_os]
    .filter(Boolean)
    .join(" "),
);
const hardware = computed(() => {
  const model = device.value ? modelLabel(device.value) : null;
  return model && model !== label.value ? model : system.value;
});

const facts = computed<Fact[]>(() => {
  const row = device.value;
  if (!row) return [];
  const list: (Fact | null)[] = [
    { key: "id", title: t("devices.fact.id"), value: row.device_id, mono: true },
    row.custom_id
      ? { key: "custom", title: t("devices.fact.custom"), value: row.custom_id, mono: true }
      : null,
    row.model
      ? { key: "model", title: t("devices.fact.model"), value: row.model, mono: true }
      : null,
    { key: "os", title: t("devices.fact.os"), value: system.value },
    row.version_builtin
      ? {
          key: "native",
          title: t("devices.fact.native"),
          value: `${row.version_builtin}${row.version_code ? ` (${row.version_code})` : ""}`,
          mono: true,
        }
      : null,
    row.is_emulator
      ? { key: "emulator", title: t("devices.fact.kind"), value: t("devices.emulator") }
      : null,
    {
      key: "first",
      title: t("devices.fact.first"),
      value: formatRelative(row.created_at, locale.value),
    },
  ];
  return list.filter((fact): fact is Fact => fact !== null);
});

async function copyId(): Promise<void> {
  if (!device.value) return;
  await copy(device.value.device_id);
  void snackbar.show({ message: t("devices.copied") });
}
</script>
