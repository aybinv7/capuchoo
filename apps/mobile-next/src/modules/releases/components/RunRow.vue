<template>
  <M3ListItem clickable :headline="headline" @click="emit('open', props.run.id)">
    <template #leading>
      <RunStatusBadge :status="props.run.status" size="l" />
    </template>
    <template #supporting>
      <span class="flex flex-col gap-0.5">
        <span class="flex min-w-0 items-center gap-1.5">
          <i-ms-commit-rounded v-if="props.run.ref" class="size-4 shrink-0" />
          <span v-if="props.run.ref" class="mono truncate" dir="ltr">{{ props.run.ref }}</span>
          <span v-if="props.run.commit_sha" class="mono shrink-0 opacity-70" dir="ltr">
            {{ props.run.commit_sha.slice(0, 7) }}
          </span>
        </span>
        <span v-if="channels.length > 0" class="truncate">→ {{ channels.join(", ") }}</span>
      </span>
    </template>
    <template #trailing>
      <span class="flex flex-col items-end gap-0.5">
        <time class="type-label-small text-on-surface-variant" :datetime="props.run.created_at">
          {{ formatRelative(props.run.created_at, locale) }}
        </time>
        <span v-if="duration" class="mono type-label-small text-on-surface-variant" dir="ltr">
          {{ duration }}
        </span>
      </span>
    </template>
  </M3ListItem>
</template>

<script setup lang="ts">
import type { Build } from "@/domains/builds/builds.repository";
import { servingChannels } from "@/domains/catalog/catalog.mappers";
import { formatDuration, formatRelative } from "@/shared/utils/format/format";
import RunStatusBadge from "./RunStatusBadge.vue";
import { elapsedMs } from "./runStatus";

/** A CI run or CLI deploy: its status, what triggered it, where it published, how long it took. */
const props = defineProps<{ run: Build; now: number }>();
const emit = defineEmits<{ open: [buildId: string] }>();
const { t, locale } = useI18n();

const headline = computed(
  () =>
    props.run.title ||
    (props.run.version_name
      ? `${t(`runs.kind.${props.run.kind}`)} ${props.run.version_name}`
      : null) ||
    t(`runs.kind.${props.run.kind}`),
);
const channels = computed(() => servingChannels(props.run.channels));
const duration = computed(() => {
  const ms = elapsedMs(props.run.started_at, props.run.finished_at, props.now);
  return ms === null ? "" : formatDuration(ms);
});
</script>
