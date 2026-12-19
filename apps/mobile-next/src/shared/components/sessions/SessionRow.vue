<template>
  <M3ListItem clickable multiline @click="emit('open')">
    <template #leading>
      <M3Shape :shape="look.shape" class="size-10 shrink-0" :class="look.tone">
        <i-ms-feedback-outline-rounded v-if="props.session.note" class="size-5" />
        <i-ms-error-outline-rounded v-else-if="props.session.error_count > 0" class="size-5" />
        <i-ms-play-arrow-rounded v-else class="size-5" />
      </M3Shape>
    </template>
    <span class="flex items-center gap-2">
      <span class="type-body-large truncate text-on-surface">{{ model }}</span>
      <span
        v-if="props.session.live"
        class="type-label-small rounded-full bg-live px-2 text-on-live"
      >
        {{ t("sessions.live") }}
      </span>
    </span>
    <template #supporting>
      <span class="flex flex-col gap-0.5">
        <span v-if="props.session.note" class="line-clamp-2 text-on-surface"
          >“{{ props.session.note }}”</span
        >
        <span>{{ facts }}</span>
      </span>
    </template>
    <template #trailing>
      <span class="flex flex-col items-end gap-1">
        <span class="mono type-label-medium text-on-surface-variant" dir="ltr">{{ length }}</span>
        <span v-if="props.session.error_count > 0" class="type-label-small text-rec">
          {{
            t("sessions.errors", { count: props.session.error_count }, props.session.error_count)
          }}
        </span>
      </span>
    </template>
  </M3ListItem>
</template>

<script setup lang="ts">
import type { MaterialShapeName } from "@cavulsqa/m3e";
import type { Recording } from "@/domains/insights/insights.repository";
import { formatDuration, formatRelative } from "@/shared/utils/format/format";

/** One recorded session: whose phone, which build, how long, and whether it is a report. */
const props = defineProps<{ session: Recording }>();
const emit = defineEmits<{ open: [] }>();
const { t, te, locale } = useI18n();

const model = computed(() => {
  try {
    const device = JSON.parse(props.session.device) as { model?: unknown };
    return typeof device.model === "string" && device.model
      ? device.model
      : props.session.device_id;
  } catch {
    return props.session.device_id;
  }
});
const length = computed(() => formatDuration(props.session.duration_ms));
const facts = computed(() =>
  [
    props.session.version_name ? `v${props.session.version_name}` : null,
    te(`sessions.start.${props.session.start}`)
      ? t(`sessions.start.${props.session.start}`)
      : props.session.start,
    formatRelative(props.session.started_at, locale.value),
  ]
    .filter(Boolean)
    .join(" · "),
);

const look = computed<{ shape: MaterialShapeName; tone: string }>(() => {
  if (props.session.note)
    return { shape: "cookie7Sided", tone: "bg-tertiary-container text-on-tertiary-container" };
  if (props.session.error_count > 0)
    return { shape: "burst", tone: "bg-rec-container text-on-rec-container" };
  return { shape: "circle", tone: "bg-surface-container-highest text-on-surface-variant" };
});
</script>
