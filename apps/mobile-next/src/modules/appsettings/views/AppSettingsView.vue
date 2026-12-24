<template>
  <AppPage
    :title="app?.name ?? t('appSettings.title')"
    :subtitle="t('appSettings.title')"
    name="app-settings"
    back
    :heading="false"
  >
    <template v-if="app" #actions>
      <M3IconButton :label="t('share.links.new')" @click="share">
        <i-ms-share-outline-rounded />
      </M3IconButton>
    </template>
    <div v-if="app" class="flex flex-col gap-5 px-4 pt-2 pb-10">
      <header class="flex items-center gap-4" data-page-title>
        <AppIconButton
          :url="summary.row.value?.icon_url ?? null"
          :name="app.name"
          :editable="icon.canChange.value"
          :busy="icon.busy.value || icon.preparing.value"
          @change="changeIcon"
        />
        <input
          ref="picker"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/*"
          class="hidden"
          tabindex="-1"
          aria-hidden="true"
          @change="onPicked"
        />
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
          :headline="t('config.title')"
          :supporting="t('config.about')"
          @click="props.f7router.navigate('/app-settings/config/')"
        >
          <template #leading><i-ms-instant-mix-outline-rounded /></template>
          <template #trailing><i-ms-chevron-right-rounded class="rtl:-scale-x-100" /></template>
        </M3ListItem>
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
          :headline="t('share.links.title')"
          :supporting="t('share.links.about')"
          @click="props.f7router.navigate('/app-settings/links/')"
        >
          <template #leading><i-ms-link-rounded /></template>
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
    <AppIconPreview
      :icon="icon.preview.value"
      :busy="icon.busy.value"
      @use="icon.upload"
      @again="choose"
      @cancel="icon.cancel"
    />
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import { appShare } from "@/shared/sharing/appShare";
import FactList, { type Fact } from "@/shared/components/layout/FactList.vue";
import { formatCount } from "@/shared/utils/format/format";
import { markRaw } from "vue";
import ImageIcon from "~icons/material-symbols/image-outline-rounded";
import DeleteIcon from "~icons/material-symbols/delete-outline-rounded";
import AppIconButton from "../components/AppIconButton.vue";
import AppIconPreview from "../components/AppIconPreview.vue";
import { useAppIcon } from "../composables/useAppIcon";
import { useAppSummary } from "../composables/useAppSummary";

const props = defineProps<{ f7router: Router.Router }>();
const { t, locale } = useI18n();
const summary = useAppSummary();
const app = summary.app;
const icon = useAppIcon();
const sheet = useActionSheet();
const picker = useTemplateRef<HTMLInputElement>("picker");
const icons = { image: markRaw(ImageIcon), remove: markRaw(DeleteIcon) };

function share() {
  if (app.value)
    appShare.open({ accountId: app.value.accountId, appId: app.value.id, nativeId: null });
}

function choose() {
  picker.value?.click();
}

async function changeIcon() {
  if (!summary.row.value?.icon_url) return choose();
  const choice = await sheet.open({
    title: t("appIcon.change"),
    groups: [
      {
        items: [
          { id: "choose", label: t("appIcon.choose"), icon: icons.image },
          { id: "remove", label: t("appIcon.remove"), icon: icons.remove, tone: "destructive" },
        ],
      },
    ],
  });
  if (choice === "choose") choose();
  else if (choice === "remove") await icon.remove();
}

function onPicked(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void icon.prepare(file);
}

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
