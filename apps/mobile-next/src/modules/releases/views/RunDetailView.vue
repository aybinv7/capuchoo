<template>
  <AppPage :title="headline" :subtitle="app?.name" name="run" back :heading="false">
    <BrandPullToRefresh :refresh="detail.refresh" :label="t('runs.refresh')" />

    <div v-if="run" class="flex flex-col gap-5 px-4 pt-2 pb-10">
      <header class="flex items-start gap-4" data-page-title>
        <M3Shape
          :shape="
            run.status === 'failed'
              ? 'burst'
              : run.status === 'succeeded'
                ? 'cookie9Sided'
                : 'softBurst'
          "
          class="size-16 shrink-0"
          :class="RUN_TONES[look.tone]"
        >
          <component
            :is="look.icon"
            class="size-8"
            :class="{ 'run-hero__spin': look.spins && !reduced }"
          />
        </M3Shape>
        <div class="flex min-w-0 flex-col gap-1">
          <span class="type-label-large" :class="RUN_INKS[look.tone]">
            {{ t(`runs.status.${run.status}`)
            }}<template v-if="duration"> · {{ duration }}</template>
          </span>
          <h1 class="type-headline-small m-0 break-words text-on-surface">{{ headline }}</h1>
          <span class="flex flex-wrap items-center gap-x-2 gap-y-1 text-on-surface-variant">
            <span v-if="run.ref" class="mono type-label-medium" dir="ltr">{{ run.ref }}</span>
            <span v-if="run.commit_sha" class="mono type-label-medium opacity-80" dir="ltr">
              {{ run.commit_sha.slice(0, 8) }}
            </span>
            <EnvironmentTag v-if="run.flavour" :environment="run.flavour" />
          </span>
        </div>
      </header>

      <FactList :facts="facts" />

      <p
        v-if="run.error"
        class="mono type-body-small m-0 rounded-lg bg-rec-container px-3 py-2 break-words text-on-rec-container"
        dir="ltr"
      >
        {{ run.error }}
      </p>
      <p v-if="detail.error.value" class="type-body-small m-0 px-2 text-rec" role="status">
        {{ detail.error.value }}
      </p>

      <M3ButtonGroup v-if="detail.canAct.value" size="s" :label="t('runs.actions')">
        <M3Button
          v-if="detail.live.value"
          variant="tonal"
          :disabled="!!detail.busy.value"
          @click="detail.cancel"
        >
          <template #icon><i-ms-stop-circle-outline-rounded /></template>
          {{ t("runs.cancel") }}
        </M3Button>
        <template v-else>
          <M3Button variant="tonal" :disabled="!!detail.busy.value" @click="detail.rerun(false)">
            <template #icon><i-ms-replay-rounded /></template>
            {{ t("runs.rerun") }}
          </M3Button>
          <M3Button
            v-if="hasFailedJob"
            variant="outlined"
            :disabled="!!detail.busy.value"
            @click="detail.rerun(true)"
          >
            {{ t("runs.rerunFailed") }}
          </M3Button>
        </template>
      </M3ButtonGroup>

      <section v-if="document && document.jobs.length > 0" class="flex flex-col gap-2">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">
          {{ t("runs.jobs", { count: document.jobs.length }) }}
        </h2>
        <RunJobs :jobs="document.jobs" :now="now" />
      </section>

      <section v-if="document && document.children.length > 0" class="flex flex-col gap-2">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">{{ t("runs.deploys") }}</h2>
        <RunDeploys :children="document.children" />
      </section>

      <section v-if="document && document.events.length > 0" class="flex flex-col gap-2">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">{{ t("runs.steps") }}</h2>
        <RunSteps :events="document.events" />
      </section>

      <ListSkeleton v-if="!document && detail.loading.value" :label="t('runs.loading')" :rows="3" />

      <M3List v-if="run.pipeline_url || run.bundle_id || run.native_id" variant="segmented">
        <M3ListItem
          v-if="run.native_id || run.bundle_id"
          clickable
          :headline="t('runs.openRelease')"
          @click="openRelease"
        >
          <template #leading><i-ms-deployed-code-outline-rounded /></template>
        </M3ListItem>
        <M3ListItem
          v-if="run.pipeline_url"
          :href="run.pipeline_url"
          :headline="t('runs.openPipeline')"
          :supporting="host(run.pipeline_url)"
        >
          <template #leading><i-ms-open-in-new-rounded /></template>
        </M3ListItem>
      </M3List>
    </div>

    <EmptyState
      v-else-if="detail.loaded.value && !detail.loading.value"
      shape="cookie6Sided"
      :headline="t('runs.gone.headline')"
      :text="detail.error.value ?? t('runs.gone.text')"
    >
      <template #icon><i-ms-account-tree-outline-rounded class="size-10" /></template>
    </EmptyState>
  </AppPage>
</template>

<script setup lang="ts">
import ListSkeleton from "@/shared/components/skeleton/ListSkeleton.vue";
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import type { Router } from "framework7/types";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import EmptyState from "@/shared/components/layout/EmptyState.vue";
import FactList, { type Fact } from "@/shared/components/layout/FactList.vue";
import { formatDuration, formatRelative } from "@/shared/utils/format/format";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import RunDeploys from "../components/RunDeploys.vue";
import RunJobs from "../components/RunJobs.vue";
import RunSteps from "../components/RunSteps.vue";
import { RUN_INKS, RUN_TONES, elapsedMs, statusLook } from "../components/runStatus";
import { useRunDetail } from "../composables/useRunDetail";

const props = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t, locale } = useI18n();
const { app } = useWorkspace();
const reduced = useReducedMotion();
const detail = useRunDetail(String(props.f7route.params.id));
const run = detail.run;
const document = detail.detail;
const tick = useNow({ interval: 1000 });
const now = computed(() => (detail.live.value ? tick.value.getTime() : Date.now()));

const look = computed(() => statusLook(run.value?.status ?? "queued"));
const headline = computed(() => {
  const row = run.value;
  if (!row) return t("runs.title");
  return (
    row.title ||
    (row.version_name
      ? `${t(`runs.kind.${row.kind}`)} ${row.version_name}`
      : t(`runs.kind.${row.kind}`))
  );
});
const duration = computed(() => {
  const ms = elapsedMs(run.value?.started_at ?? null, run.value?.finished_at ?? null, now.value);
  return ms === null ? "" : formatDuration(ms);
});
const hasFailedJob = computed(
  () => document.value?.jobs.some((job) => job.status === "failed") ?? false,
);

const facts = computed<Fact[]>(() => {
  const row = run.value;
  if (!row) return [];
  const list: (Fact | null)[] = [
    { key: "kind", title: t("runs.fact.kind"), value: t(`runs.kind.${row.kind}`) },
    row.trigger
      ? { key: "trigger", title: t("runs.fact.trigger"), value: row.trigger, mono: true }
      : null,
    { key: "source", title: t("runs.fact.source"), value: row.source },
    row.workflow
      ? { key: "workflow", title: t("runs.fact.workflow"), value: row.workflow, mono: true }
      : null,
    row.actor_email ? { key: "actor", title: t("runs.fact.actor"), value: row.actor_email } : null,
    {
      key: "created",
      title: t("runs.fact.created"),
      value: formatRelative(row.created_at, locale.value),
    },
  ];
  return list.filter((fact): fact is Fact => fact !== null);
});

function host(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function openRelease(): void {
  const row = run.value;
  if (!row) return;
  if (row.native_id) props.f7router.navigate(`/builds/native/${row.native_id}/`);
  else if (row.bundle_id) props.f7router.navigate(`/builds/bundle/${row.bundle_id}/`);
}
</script>

<style scoped>
.run-hero__spin {
  animation: run-hero-spin 1.1s linear infinite;
}
@keyframes run-hero-spin {
  to {
    rotate: 360deg;
  }
}
</style>
