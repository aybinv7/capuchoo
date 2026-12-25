<template>
  <AppPage :title="t('tabs.builds')" :subtitle="app?.name" name="builds">
    <template v-if="app" #bottom>
      <M3Tabs v-model="view" variant="primary" :label="t('runs.views')">
        <M3Tab value="releases" :label="t('runs.releases')" />
        <M3Tab value="runs" :label="runsLabel" />
      </M3Tabs>
      <EnvironmentSwitch
        v-if="view === 'releases' && list.flavours.value.length > 1"
        :options="list.flavours.value"
        :model-value="list.flavour.value"
        @update:model-value="list.choose"
      />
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
        <ListSkeleton
          v-else-if="list.syncing.value || !runs.loaded.value"
          :label="t('builds.loading')"
        />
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
        <div v-if="list.days.value.length > 0" class="pb-24">
          <section v-for="day in list.days.value" :key="day.key">
            <SectionHeader :title="dayHeading(day.key, now, locale)" />
            <M3List :label="dayHeading(day.key, now, locale)">
              <BuildRow
                v-for="build in day.items"
                :key="`${build.kind}:${build.id}`"
                v-bind="rowOf(build)"
                context="timeline"
                clickable
                @open="openBuild(build)"
              />
            </M3List>
          </section>
        </div>
        <ListSkeleton
          v-else-if="list.syncing.value || !list.loaded.value"
          :label="t('builds.loading')"
        />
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
import ListSkeleton from "@/shared/components/skeleton/ListSkeleton.vue";
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import type { Router } from "framework7/types";
import BuildRow from "@/shared/components/catalog/BuildRow.vue";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import EnvironmentSwitch from "../components/EnvironmentSwitch.vue";
import RunRow from "../components/RunRow.vue";
import { useBuildList, type BuildItem } from "../composables/useBuildList";
import { useRunList } from "../composables/useRunList";
import { dayHeading } from "../utils/timeline";

const props = defineProps<{ f7router: Router.Router }>();

const { t, locale } = useI18n();
const snackbar = useSnackbar();
const failure = useApiFailure();
const list = useBuildList();
const app = list.app;

const runs = useRunList();
const view = ref<"runs" | "releases">("releases");
const now = useNow({ interval: 30_000 });
const runsLabel = computed(() => {
  const count = runs.active.value;
  return count > 0 ? t("runs.tabActive", { count }, count) : t("runs.tab");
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
