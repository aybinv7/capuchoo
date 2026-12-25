<template>
  <div class="flex flex-col gap-3">
    <section v-for="group in groups" :key="group.stage ?? ''" class="flex flex-col gap-1">
      <h3
        v-if="group.stage"
        class="mono type-label-medium m-0 px-2 text-on-surface-variant"
        dir="ltr"
      >
        {{ group.stage }}
      </h3>
      <div class="overflow-hidden rounded-xl bg-surface-container">
        <div
          v-for="job in group.jobs"
          :key="job.id"
          class="border-b border-outline-variant last:border-b-0"
        >
          <button
            v-ripple
            type="button"
            class="run-job m3-state flex w-full items-center gap-3 px-4 py-3 text-start"
            :aria-expanded="open.has(job.id)"
            :disabled="job.steps.length === 0"
            @click="toggle(job.id)"
          >
            <RunStatusBadge :status="job.status" />
            <span class="type-body-large min-w-0 flex-1 truncate text-on-surface">{{
              job.name
            }}</span>
            <span v-if="job.attempt > 1" class="type-label-small text-on-surface-variant">
              {{ t("runs.attempt", { attempt: job.attempt }) }}
            </span>
            <span class="mono type-label-medium text-on-surface-variant" dir="ltr">
              {{ duration(job.started_at, job.finished_at) }}
            </span>
            <i-ms-expand-more-rounded
              v-if="job.steps.length > 0"
              class="run-job__chevron size-5 text-on-surface-variant"
              :class="{ 'run-job__chevron--open': open.has(job.id) }"
            />
          </button>
          <ol v-if="open.has(job.id)" class="m-0 flex list-none flex-col gap-1 px-4 pb-3 ps-13">
            <li v-for="step in job.steps" :key="step.number" class="flex items-center gap-2">
              <span
                class="size-1.5 shrink-0 rounded-full"
                :class="dot(step.status)"
                aria-hidden="true"
              />
              <span class="type-body-small min-w-0 flex-1 truncate text-on-surface">{{
                step.name
              }}</span>
              <span class="mono type-label-small text-on-surface-variant" dir="ltr">
                {{ duration(step.started_at, step.completed_at) }}
              </span>
            </li>
          </ol>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";
import type { ServerBuildJob } from "@/shared/api/builds.types";
import { formatDuration } from "@/shared/utils/format/format";
import RunStatusBadge from "./RunStatusBadge.vue";
import { elapsedMs, statusLook } from "./runStatus";

/**
 * The run's CI jobs, grouped by stage in the order the provider reported them. A job opens to its
 * steps; a failed job starts open, since that is the one anyone came to read.
 */
const props = defineProps<{ jobs: readonly ServerBuildJob[]; now: number }>();
const { t } = useI18n();
const open = ref(new Set<string>());

const groups = computed(() => {
  const byStage = new Map<string | null, ServerBuildJob[]>();
  for (const job of props.jobs) {
    const list = byStage.get(job.stage) ?? [];
    list.push(job);
    byStage.set(job.stage, list);
  }
  return [...byStage.entries()].map(([stage, jobs]) => ({ stage, jobs }));
});

watch(
  () => props.jobs.filter((job) => job.status === "failed").map((job) => job.id),
  (failed) => {
    if (failed.length === 0) return;
    open.value = new Set([...open.value, ...failed]);
  },
  { immediate: true },
);

function toggle(id: string): void {
  const next = new Set(open.value);
  if (!next.delete(id)) next.add(id);
  open.value = next;
}

function duration(start: string | null, end: string | null): string {
  const ms = elapsedMs(start, end, props.now);
  return ms === null ? "" : formatDuration(ms);
}

const DOTS = {
  success: "bg-success",
  rec: "bg-rec",
  select: "bg-on-surface",
  neutral: "bg-outline",
} as const;

function dot(status: string): string {
  return DOTS[statusLook(status).tone];
}
</script>

<style scoped>
.run-job {
  border: 0;
  background: transparent;
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.run-job:disabled {
  cursor: default;
}
.run-job__chevron {
  transition: rotate var(--md-sys-motion-spring-fast-spatial-duration)
    var(--md-sys-motion-spring-fast-spatial);
}
.run-job__chevron--open {
  rotate: 180deg;
}
</style>
