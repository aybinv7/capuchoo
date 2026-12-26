<template>
  <M3ListItem clickable multiline :supporting="supporting" @click="emit('open')">
    <template #leading>
      <M3Shape
        shape="pill"
        class="size-10 shrink-0 bg-secondary-container text-on-secondary-container"
      >
        <i-ms-play-arrow-rounded class="size-5" />
      </M3Shape>
    </template>
    <span class="type-body-large truncate text-on-surface">
      {{ person ?? phone }}
    </span>
    <template #trailing>
      <span class="mono type-label-medium text-on-surface-variant" dir="ltr">{{ offset }}</span>
    </template>
  </M3ListItem>
</template>

<script setup lang="ts">
import type { OwnedIssueSession } from "@/domains/insights/insights.repository";
import { ownerLabel } from "@/shared/utils/device/deviceOwner";
import { formatDuration, formatRelative } from "@/shared/utils/format/format";

/** A session the error happened in and who it happened to; opening it plays from just before it. */
const props = defineProps<{ session: OwnedIssueSession }>();
const emit = defineEmits<{ open: [] }>();
const { t, locale } = useI18n();

const offset = computed(() => formatDuration(props.session.offset_ms));
const phone = computed(() => props.session.device_label ?? props.session.device_id);
const person = computed(() => ownerLabel(props.session.owner_attributes));
const supporting = computed(() =>
  [
    person.value ? phone.value : null,
    props.session.version_name ? `v${props.session.version_name}` : null,
    formatRelative(props.session.started_at, locale.value),
    props.session.occurrences > 1 ? t("errors.times", { count: props.session.occurrences }) : null,
    props.session.note,
  ]
    .filter(Boolean)
    .join(" · "),
);
</script>
