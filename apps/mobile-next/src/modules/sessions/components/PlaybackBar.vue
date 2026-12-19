<template>
  <div class="flex flex-col px-4" dir="ltr">
    <div class="relative" @pointerdown.capture="grab">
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
      <div class="playback-marks pointer-events-none absolute inset-x-0" aria-hidden="true">
        <span
          v-for="(mark, index) in props.marks"
          :key="index"
          class="playback-marks__mark"
          :class="mark.tone === 'error' ? 'bg-rec' : 'bg-warning'"
          :style="{ insetInlineStart: `${mark.ratio * 100}%` }"
        />
      </div>
    </div>
    <div class="mono type-label-small flex justify-between text-on-surface-variant">
      <span>{{ formatDuration(props.time) }}</span>
      <span>{{ formatDuration(props.duration) }}</span>
    </div>
    <div class="grid grid-cols-[1fr_auto_1fr] items-center">
      <M3Chip
        kind="assist"
        class="justify-self-start"
        :label="`${props.speed}×`"
        @click="emit('speed', nextSpeed)"
      />
      <div class="flex items-center gap-2">
        <M3IconButton :label="t('replay.back')" @click="emit('seek', props.time - JUMP_MS)">
          <i-ms-replay-5-rounded />
        </M3IconButton>
        <M3IconButton
          variant="filled"
          size="m"
          :label="props.playing ? t('replay.pause') : t('replay.play')"
          :disabled="props.duration <= 0"
          @click="toggle"
        >
          <i-ms-pause-rounded v-if="props.playing" />
          <i-ms-play-arrow-rounded v-else />
        </M3IconButton>
        <M3IconButton :label="t('replay.forward')" @click="emit('seek', props.time + JUMP_MS)">
          <i-ms-forward-5-rounded />
        </M3IconButton>
      </div>
      <M3IconButton
        class="justify-self-end"
        toggle
        :label="t('replay.skipIdle')"
        :selected="props.skipInactive"
        @update:selected="(value: boolean) => emit('skip', value)"
      >
        <i-ms-fast-forward-rounded v-if="props.skipInactive" />
        <i-ms-fast-forward-outline-rounded v-else />
      </M3IconButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatDuration } from "@/shared/utils/format/format";
import type { TimelineMark } from "../utils/timelineMarks";

const JUMP_MS = 5000;
const SPEEDS = [1, 2, 4, 8] as const;

/**
 * The transport, laid out as a media player is: the scrubber with its two times under it, then
 * speed, the jump-play-jump cluster in the middle, and skipping idle stretches as a toggle - one row
 * that fits a 360dp screen without wrapping a time onto three lines. Errors and warnings sit on the
 * track itself as marks in their colour, so where a session broke shows before it plays.
 */
const props = defineProps<{
  time: number;
  duration: number;
  playing: boolean;
  speed: number;
  skipInactive: boolean;
  marks: readonly TimelineMark[];
}>();
const emit = defineEmits<{
  play: [];
  pause: [];
  seek: [ms: number];
  scrubStart: [];
  scrubEnd: [];
  speed: [value: number];
  skip: [value: boolean];
}>();
const { t } = useI18n();

const dragging = shallowRef(false);

function grab(): void {
  if (props.duration <= 0) return;
  dragging.value = true;
  emit("scrubStart");
}

function release(): void {
  if (!dragging.value) return;
  dragging.value = false;
  emit("scrubEnd");
}

useEventListener(window, "pointerup", release);
useEventListener(window, "pointercancel", release);

function toggle(): void {
  if (props.playing) emit("pause");
  else emit("play");
}

const nextSpeed = computed(() => {
  const index = SPEEDS.indexOf(props.speed as (typeof SPEEDS)[number]);
  return SPEEDS[(index + 1) % SPEEDS.length]!;
});
</script>

<style scoped>
.playback-marks {
  top: 50%;
  height: 0;
}
.playback-marks__mark {
  position: absolute;
  top: 0;
  width: 4px;
  height: 18px;
  border-radius: 2px;
  box-shadow: 0 0 0 1.5px var(--md-sys-color-surface);
  translate: -50% -50%;
}
</style>
