<template>
  <div class="flex flex-col gap-1 px-4" dir="ltr">
    <M3Slider
      size="xs"
      :label="t('replay.position')"
      :min="0"
      :max="Math.max(1, props.duration)"
      :step="100"
      :model-value="props.time"
      :format="formatDuration"
      :disabled="props.duration <= 0"
      @update:model-value="(value: number) => emit('seek', value)"
    />
    <div class="flex items-center gap-2">
      <M3IconButton
        variant="filled"
        :label="props.playing ? t('replay.pause') : t('replay.play')"
        :disabled="props.duration <= 0"
        @click="toggle"
      >
        <i-ms-pause-rounded v-if="props.playing" />
        <i-ms-play-arrow-rounded v-else />
      </M3IconButton>
      <M3IconButton :label="t('replay.back')" @click="emit('seek', props.time - JUMP_MS)">
        <i-ms-replay-5-rounded />
      </M3IconButton>
      <M3IconButton :label="t('replay.forward')" @click="emit('seek', props.time + JUMP_MS)">
        <i-ms-forward-5-rounded />
      </M3IconButton>
      <span class="mono type-label-medium flex-1 text-on-surface-variant">
        {{ formatDuration(props.time) }} / {{ formatDuration(props.duration) }}
      </span>
      <M3Chip kind="assist" :label="`${props.speed}×`" @click="emit('speed', nextSpeed)" />
      <M3Chip
        kind="filter"
        :label="t('replay.skipIdle')"
        :selected="props.skipInactive"
        @update:selected="(value: boolean) => emit('skip', value)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatDuration } from "@/shared/utils/format/format";

const JUMP_MS = 5000;
const SPEEDS = [1, 2, 4, 8] as const;

/** The transport: scrub, play or pause, jump five seconds, speed, and skipping idle stretches. */
const props = defineProps<{
  time: number;
  duration: number;
  playing: boolean;
  speed: number;
  skipInactive: boolean;
}>();
const emit = defineEmits<{
  play: [];
  pause: [];
  seek: [ms: number];
  speed: [value: number];
  skip: [value: boolean];
}>();
const { t } = useI18n();

function toggle(): void {
  if (props.playing) emit("pause");
  else emit("play");
}

const nextSpeed = computed(() => {
  const index = SPEEDS.indexOf(props.speed as (typeof SPEEDS)[number]);
  return SPEEDS[(index + 1) % SPEEDS.length]!;
});
</script>
