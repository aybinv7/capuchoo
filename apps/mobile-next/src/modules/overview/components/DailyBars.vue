<template>
  <M3BarChart
    stacked
    :height="160"
    :labels="labels"
    :series="series"
    :label="t('overview.daily.label', { days: props.days.length })"
    :format="(value: number) => formatCount(value, locale)"
  />
</template>

<script setup lang="ts">
import type { ChartSeries } from "@cavulsqa/m3e-vue";
import { formatCount } from "@/shared/utils/format/format";
import type { DayCount } from "../composables/useOverview";

/**
 * Sessions per day, the ones that hit an error stacked at the base in the recording signal so a
 * bad day reads at a glance; clean sessions in ink above. One scale, from zero.
 */
const props = defineProps<{ days: readonly DayCount[] }>();
const { t, locale } = useI18n();

const labels = computed(() =>
  props.days.map((day) => {
    const date = new Date(`${day.day.slice(0, 10)}T00:00:00`);
    return Number.isNaN(date.getTime())
      ? day.day
      : new Intl.DateTimeFormat(locale.value, { day: "numeric", month: "short" }).format(date);
  }),
);

const series = computed<ChartSeries[]>(() => [
  {
    label: t("overview.daily.errors"),
    values: props.days.map((day) => day.error_sessions),
    color: "var(--md-sys-color-rec)",
  },
  {
    label: t("overview.daily.clean"),
    values: props.days.map((day) => Math.max(0, day.sessions - day.error_sessions)),
    color: "var(--md-sys-color-on-surface-variant)",
  },
]);
</script>
