<template>
  <AppPage :title="t('tabs.builds')" :subtitle="app?.name" name="builds">
    <template v-if="app" #bottom>
      <M3Tabs v-model="view" variant="primary" :label="t('runs.views')">
        <M3Tab value="runs" :label="t('runs.tab', { count: runs.runs.value.length })" />
        <M3Tab value="releases" :label="t('runs.releases')" />
      </M3Tabs>
    </template>

    <NoAppState v-if="!app" :text="t('builds.empty')" />
    <template v-else>
      <BrandPullToRefresh :refresh="refresh" :label="t('builds.refresh')" />

      <div v-if="view === 'runs'" class="pt-2 pb-24">
        <M3List v-if="runs.runs.value.length > 0" :label="t('runs.title')">
          <RunRow
            v-for="run in runs.runs.value"
            :key="run.id"
            :run="run"
            :now="now.getTime()"
            @open="props.f7router.navigate(`/builds/runs/${$event}/`)"
          />
        </M3List>
        <div v-else-if="list.syncing.value || !runs.loaded.value" class="flex justify-center py-16">
          <M3LoadingIndicator :label="t('builds.loading')" />
        </div>
        <EmptyState
          v-else
          shape="clover4Leaf"
          :headline="t('runs.none.headline')"
          :text="t('runs.none.text')"
        >
          <template #icon><i-ms-account-tree-outline-rounded class="size-10" /></template>
        </EmptyState>
      </div>

      <template v-else>
        <div
          v-if="list.flavours.value.length > 1"
          class="flex gap-2 overflow-x-auto px-4 pt-3"
          data-no-drawer-swipe
        >
          <M3Chip
            v-for="key in list.flavours.value"
            :key="key"
            kind="filter"
            :label="t(`environments.${key}`)"
            :selected="list.flavour.value === key"
            @update:selected="chosen = key"
          />
        </div>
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
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import type { Router } from "framework7/types";
import BuildRow from "@/shared/components/catalog/BuildRow.vue";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import RunRow from "../components/RunRow.vue";
import { useBuildList, type BuildItem } from "../composables/useBuildList";
import { useRunList } from "../composables/useRunList";
import type { FlavourKey } from "../composables/useFlavours";

const props = defineProps<{ f7router: Router.Router }>();

const { t } = useI18n();
const snackbar = useSnackbar();
const failure = useApiFailure();
const chosen = ref<FlavourKey | null>(null);
const list = useBuildList(chosen);
const app = list.app;

const runs = useRunList();
const view = ref<"runs" | "releases">("runs");
const now = useNow({ interval: 30_000 });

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
