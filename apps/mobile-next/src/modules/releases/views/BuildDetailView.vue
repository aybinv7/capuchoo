<template>
  <AppPage :title="title" :subtitle="app?.name" name="build" back :heading="false">
    <div v-if="artefact" class="flex flex-col gap-5 px-4 pt-2 pb-28">
      <header class="flex items-center gap-4" data-page-title>
        <M3Shape
          :shape="artefact.kind === 'native' ? 'clover4Leaf' : 'cookie9Sided'"
          class="size-16 shrink-0"
          :class="
            detail.serving.value.length > 0
              ? 'bg-live-container text-on-live-container'
              : 'bg-surface-container-highest text-on-surface'
          "
        >
          <i-ms-android-rounded v-if="artefact.kind === 'native'" class="size-8" />
          <i-ms-web-rounded v-else class="size-8" />
        </M3Shape>
        <div class="flex min-w-0 flex-col gap-1">
          <span class="type-label-large text-on-surface-variant">
            {{ t(artefact.kind === "native" ? "builds.kind.native" : "builds.kind.bundle") }}
          </span>
          <span class="mono type-headline-small truncate text-on-surface" dir="ltr">{{
            version
          }}</span>
          <span class="flex items-center gap-2">
            <EnvironmentTag :environment="artefact.row.flavour" />
            <span v-if="artefact.row.required" class="type-label-medium text-warning">
              {{ t("builds.required") }}
            </span>
          </span>
        </div>
      </header>

      <section
        v-if="download.supported.value"
        class="bevel flex flex-col gap-3 rounded-lg bg-surface-container-low p-4"
      >
        <span class="type-title-small text-on-surface">{{ t("downloads.onThisPhone") }}</span>
        <DownloadAction
          v-if="deviceReady"
          :state="download.state.value"
          :size="formatBytes(artefact.row.size_bytes, locale)"
          :busy="controls.busy.value !== null"
          @download="download.request.value && controls.download(download.request.value)"
          @cancel="download.key.value && controls.cancel(download.key.value)"
          @install="download.key.value && controls.install(download.key.value)"
          @uninstall="controls.uninstall(download.packageName.value)"
          @open="controls.open(download.packageName.value)"
          @remove="download.key.value && controls.remove(download.key.value, version)"
        />
        <p v-else class="type-body-small text-on-surface-variant">{{ t("downloads.empty.web") }}</p>
      </section>

      <div class="grid grid-cols-2 gap-2">
        <StatTile :label="t('builds.size')" :value="formatBytes(artefact.row.size_bytes, locale)" />
        <StatTile
          :label="t('builds.uploaded')"
          :value="formatRelative(artefact.row.created_at, locale)"
          :hint="artefact.row.uploaded_by ?? undefined"
        />
        <StatTile
          v-if="artefact.kind === 'native' && artefact.row.min_sdk"
          :label="t('builds.minSdk')"
          :value="String(artefact.row.min_sdk)"
        />
        <StatTile
          v-if="artefact.kind === 'bundle' && artefact.row.min_native_version"
          :label="t('builds.minNative')"
          :value="String(artefact.row.min_native_version)"
        />
        <StatTile
          :label="t('builds.signature')"
          :value="artefact.row.signed ? t('builds.signed') : t('builds.unsigned')"
          :tone="artefact.row.signed ? 'neutral' : 'warning'"
        />
      </div>

      <section class="flex flex-col gap-2">
        <SectionHeader :title="t('builds.servedBy')" />
        <div v-if="detail.serving.value.length > 0" class="flex flex-wrap gap-2 px-1">
          <M3Chip v-for="name in detail.serving.value" :key="name" :label="name" kind="assist">
            <template #icon><i-ms-alt-route-rounded /></template>
          </M3Chip>
        </div>
        <p v-else class="type-body-medium px-1 text-on-surface-variant">
          {{ t("builds.servedByNone") }}
        </p>
      </section>

      <section v-if="artefact.row.release_notes" class="flex flex-col gap-2">
        <SectionHeader :title="t('builds.notes')" />
        <p
          class="type-body-medium bevel rounded-lg bg-surface-container-low p-4 whitespace-pre-line text-on-surface"
        >
          {{ artefact.row.release_notes }}
        </p>
      </section>

      <section class="flex flex-col gap-2">
        <SectionHeader :title="t('builds.fingerprints')" />
        <dl class="bevel flex flex-col gap-3 rounded-lg bg-surface-container-low p-4">
          <div v-if="artefact.row.sha256" class="flex flex-col gap-0.5">
            <dt class="type-label-medium text-on-surface-variant">SHA-256</dt>
            <dd class="mono type-body-small break-all text-on-surface" dir="ltr">
              {{ artefact.row.sha256 }}
            </dd>
          </div>
          <div
            v-if="artefact.kind === 'native' && artefact.row.signing_cert_sha256"
            class="flex flex-col gap-0.5"
          >
            <dt class="type-label-medium text-on-surface-variant">{{ t("builds.certificate") }}</dt>
            <dd class="mono type-body-small break-all text-on-surface" dir="ltr">
              {{ artefact.row.signing_cert_sha256 }}
            </dd>
          </div>
        </dl>
      </section>
    </div>
    <DetailSkeleton v-else-if="detail.loading.value" :label="t('builds.loading')" />
    <EmptyState v-else :headline="t('builds.gone.headline')" :text="t('builds.gone.text')">
      <template #icon><i-ms-search-off-rounded class="size-10" /></template>
    </EmptyState>

    <template v-if="artefact && access.allows('developer')" #fab="{ extended }">
      <M3Fab
        :label="t('delivery.deliverTo')"
        :extended="extended"
        :disabled="!!delivery.busy.value"
        @click="sheetOpen = true"
      >
        <i-ms-send-rounded class="rtl:-scale-x-100" />
      </M3Fab>
    </template>
    <template #fixed>
      <DeliverSheet
        v-if="artefact"
        v-model:open="sheetOpen"
        :version="version"
        :options="options"
        @choose="deliverTo"
      />
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import DetailSkeleton from "@/shared/components/skeleton/DetailSkeleton.vue";
import type { Router } from "framework7/types";
import type { Channel } from "@/domains/catalog/catalog.repository";
import { useAccess } from "@/shared/access/useAccess";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import StatTile from "@/shared/components/catalog/StatTile.vue";
import DownloadAction from "@/shared/components/downloads/DownloadAction.vue";
import { useDownloadControls } from "@/shared/downloads/useDownloadControls";
import { deviceAvailable } from "@/shared/native/device";
import { formatBytes, formatRelative } from "@/shared/utils/format/format";
import DeliverSheet, { type DeliverOption } from "../components/DeliverSheet.vue";
import { isBuildKind, useBuildDetail } from "../composables/useBuildDetail";
import { useBuildDownload } from "../composables/useBuildDownload";
import { useDelivery } from "../composables/useDelivery";

const props = defineProps<{ f7route: Router.Route }>();

const { t, locale } = useI18n();
const access = useAccess();
const delivery = useDelivery();
const kind = isBuildKind(props.f7route.params.kind) ? props.f7route.params.kind : "native";
const detail = useBuildDetail(kind, props.f7route.params.id ?? "");
const app = detail.app;
const artefact = detail.artefact;
const sheetOpen = ref(false);
const download = useBuildDownload(artefact);
const controls = useDownloadControls();
const deviceReady = deviceAvailable();

const version = computed(() => {
  const current = artefact.value;
  if (!current) return "";
  return current.kind === "native"
    ? `${current.row.version_name} (${current.row.version_code})`
    : current.row.version_name;
});
const title = computed(() => version.value || t("builds.title"));

const options = computed<DeliverOption[]>(() => {
  const current = artefact.value;
  if (!current) return [];
  return detail.channels.value
    .filter((channel) => channel.kind === "release")
    .map((channel) => ({
      channel,
      block: delivery.blockFor(channel, current),
    }))
    .sort((a, b) => Number(a.block !== null) - Number(b.block !== null));
});

function deliverTo(channel: Channel) {
  const current = artefact.value;
  if (current) void delivery.deliver(channel, current);
}
</script>
