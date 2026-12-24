<template>
  <AppPage :title="t('downloads.title')" name="downloads" back>
    <div v-if="library.groups.value.length > 0" class="flex flex-col gap-2 pb-10">
      <p class="type-label-medium px-5 pt-1 text-on-surface-variant">{{ storage }}</p>
      <template v-for="group in library.groups.value" :key="group.bundleId + group.appName">
        <SectionHeader :title="group.appName" />
        <div class="flex flex-col gap-3 px-4">
          <LibraryItemCard
            v-for="item in group.items"
            :key="item.row.account_id + item.row.artefact_id"
            :item="item"
            :busy="
              controls.busy.value === item.row.artefact_id ||
              controls.busy.value === item.packageName
            "
            @download="controls.download(requestOf(item))"
            @cancel="controls.cancel(keyOf(item))"
            @install="controls.install(keyOf(item))"
            @uninstall="controls.uninstall(item.packageName)"
            @open="controls.open(item.packageName)"
            @remove="controls.remove(keyOf(item), item.row.version_name)"
            @share="share(item)"
          />
        </div>
      </template>
    </div>
    <EmptyState
      v-else-if="!library.loading.value"
      shape="arch"
      :headline="t('downloads.empty.headline')"
      :text="library.available ? t('downloads.empty.text') : t('downloads.empty.web')"
    >
      <template #icon><i-ms-download-rounded class="size-10" /></template>
    </EmptyState>
  </AppPage>
</template>

<script setup lang="ts">
import type { DownloadKey, DownloadRequest } from "@/shared/downloads/downloadBridge";
import { useDownloadControls } from "@/shared/downloads/useDownloadControls";
import { appShare } from "@/shared/sharing/appShare";
import { formatBytes } from "@/shared/utils/format/format";
import LibraryItemCard from "../components/LibraryItem.vue";
import { useLibrary, type LibraryItem } from "../composables/useLibrary";

const { t, locale } = useI18n();
const library = useLibrary();
const controls = useDownloadControls();

const storage = computed(() => {
  const used = formatBytes(library.usedBytes.value, locale.value);
  return library.freeBytes.value === null
    ? t("downloads.used", { used })
    : t("downloads.usedFree", { used, free: formatBytes(library.freeBytes.value, locale.value) });
});

function keyOf(item: LibraryItem): DownloadKey {
  return { accountId: item.row.account_id, artefactId: item.row.artefact_id };
}

function share(item: LibraryItem) {
  const { account_id, app_id, artefact_id } = item.row;
  appShare.open({ accountId: account_id, appId: app_id, nativeId: artefact_id });
}

function requestOf(item: LibraryItem): DownloadRequest {
  const row = item.row;
  return {
    accountId: row.account_id,
    artefactId: row.artefact_id,
    appId: row.app_id,
    appName: row.app_name,
    bundleId: row.bundle_id,
    versionName: row.version_name,
    versionCode: row.version_code,
    flavour: row.flavour,
    expectedSha256: row.expected_sha256,
    expectedBytes: row.expected_bytes,
  };
}
</script>
