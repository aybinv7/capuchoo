<template>
  <AppPage :title="t('tabs.builds')" :subtitle="app?.name" name="builds">
    <template v-if="app && list.flavours.value.length > 1" #bottom>
      <M3Tabs v-model="selected" variant="secondary" scrollable :label="t('builds.flavours')">
        <M3Tab
          v-for="key in list.flavours.value"
          :key="key"
          :value="key"
          :label="t(`environments.${key}`)"
        />
      </M3Tabs>
    </template>

    <NoAppState v-if="!app" :text="t('builds.empty')" />
    <template v-else>
      <M3PullToRefresh :refresh="refresh" :label="t('builds.refresh')" />
      <div v-if="list.natives.value.length > 0 || list.bundles.value.length > 0" class="pb-24">
        <template v-if="list.natives.value.length > 0">
          <SectionHeader :title="t('builds.native', { count: list.natives.value.length })" />
          <M3List :label="t('builds.nativeLabel')">
            <BuildRow
              v-for="build in list.natives.value"
              :key="build.id"
              v-bind="rowOf(build)"
              clickable
              @open="openBuild(build)"
            />
          </M3List>
        </template>
        <template v-if="list.bundles.value.length > 0">
          <SectionHeader :title="t('builds.bundles', { count: list.bundles.value.length })" />
          <M3List :label="t('builds.bundlesLabel')">
            <BuildRow
              v-for="build in list.bundles.value"
              :key="build.id"
              v-bind="rowOf(build)"
              clickable
              @open="openBuild(build)"
            />
          </M3List>
        </template>
      </div>
      <div v-else-if="list.syncing.value || !list.loaded.value" class="flex justify-center py-16">
        <M3LoadingIndicator :label="t('builds.loading')" />
      </div>
      <EmptyState
        v-else
        shape="cookie6Sided"
        :headline="t('builds.none.headline')"
        :text="t('builds.none.text')"
      >
        <template #icon><i-ms-deployed-code-outline-rounded class="size-10" /></template>
      </EmptyState>
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import BuildRow from "@/shared/components/catalog/BuildRow.vue";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { useBuildList, type BuildItem } from "../composables/useBuildList";
import type { FlavourKey } from "../composables/useFlavours";

const props = defineProps<{ f7router: Router.Router }>();

const { t } = useI18n();
const snackbar = useSnackbar();
const failure = useApiFailure();
const chosen = ref<FlavourKey | null>(null);
const list = useBuildList(chosen);
const app = list.app;

const selected = computed({
  get: () => list.flavour.value ?? undefined,
  set: (value) => {
    chosen.value = (value as FlavourKey | undefined) ?? null;
  },
});

function rowOf(build: BuildItem) {
  return {
    kind: build.kind,
    versionName: build.versionName,
    versionCode: build.versionCode,
    flavour: build.flavour,
    createdAt: build.createdAt,
    sizeBytes: build.sizeBytes,
    channels: build.channels,
    required: build.required,
  };
}

async function refresh(): Promise<void> {
  try {
    await list.refresh();
  } catch (error) {
    void snackbar.show({ message: failure.describe(error) });
  }
}

function openBuild(build: BuildItem) {
  props.f7router.navigate(`/builds/${build.kind}/${build.id}/`);
}
</script>
