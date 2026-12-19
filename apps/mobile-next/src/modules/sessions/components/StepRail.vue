<template>
  <section class="step-rail flex flex-col" :aria-label="t('replay.activity')">
    <header class="step-rail__header flex shrink-0 items-center gap-1 pe-2">
      <div class="min-w-0 flex-1"><slot name="header" /></div>
      <M3IconButton
        toggle
        :selected="follow.following.value"
        :disabled="props.items.length === 0"
        :label="follow.following.value ? t('replay.rail.following') : t('replay.rail.follow')"
        @update:selected="(on: boolean) => (on ? follow.resume() : follow.pause())"
      >
        <i-ms-my-location-rounded v-if="follow.following.value" />
        <i-ms-my-location-outline-rounded v-else />
      </M3IconButton>
    </header>
    <div
      v-if="props.items.length > 0"
      ref="rail"
      class="step-rail__scroller relative min-h-0 flex-1 overflow-y-auto px-3"
    >
      <div :style="{ height: `${view.before.value}px` }" aria-hidden="true" />
      <StepRailRow
        v-for="row in rows"
        :key="row.item.id"
        :item="row.item"
        :index="row.index"
        :current="row.index === props.current"
        :distance="distanceOf(row.index)"
        @activate="emit('open', row.item)"
      />
      <div :style="{ height: `${view.after.value}px` }" aria-hidden="true" />
    </div>
    <p
      v-else
      class="type-body-medium m-0 flex min-h-0 flex-1 items-center justify-center px-6 text-on-surface-variant"
    >
      {{ props.empty ?? t("replay.quiet") }}
    </p>
  </section>
</template>

<script setup lang="ts">
import type { ActivityItem } from "../composables/useSessionActivity";
import { useRailFollow } from "../composables/useRailFollow";
import { useRailWindow } from "../composables/useRailWindow";
import StepRailRow from "./StepRailRow.vue";

/**
 * A lens of the session kept in step with the video on a dial: the playhead's moment in the
 * middle, the ones before and after turning away around it. Any row opens its details; jumping is
 * the sheet's to do, so reading never moves the video. Its controls sit in a header of their own -
 * floating over the dial, they caught the taps meant for it. Only the rows near what is on screen
 * are drawn, so a console of thousands of lines scrolls like a short list.
 */
const props = defineProps<{
  items: readonly ActivityItem[];
  current: number;
  playing: boolean;
  /** What to say when the lens has nothing. */
  empty?: string;
}>();
const emit = defineEmits<{ open: [item: ActivityItem] }>();
const { t } = useI18n();

const rail = useTemplateRef<HTMLElement>("rail");
const current = toRef(() => props.current);
const follow = useRailFollow({ rail, current, playing: toRef(() => props.playing) });
const view = useRailWindow({
  rail,
  count: toRef(() => props.items.length),
  current,
  following: follow.following,
});

const rows = computed(() => {
  const { start, end } = view.range.value;
  return props.items.slice(start, end).map((item, offset) => ({ item, index: start + offset }));
});

function distanceOf(index: number): number {
  return props.current < 0 ? Math.min(index + 1, 4) : Math.min(Math.abs(index - props.current), 4);
}

defineExpose({ resume: follow.resume, recentre: follow.recentre });
</script>

<style scoped>
.step-rail {
  --rail-height: clamp(256px, 36dvh, 340px);
  --rail-header: 48px;
  height: var(--rail-height);
}
.step-rail__header {
  height: var(--rail-header);
}
.step-rail__scroller {
  padding-block: calc((var(--rail-height) - var(--rail-header)) / 2 - 32px);
  perspective: 560px;
  overscroll-behavior: contain;
  scrollbar-width: none;
  mask-image: linear-gradient(to bottom, transparent, black 22%, black 78%, transparent);
}
.step-rail__scroller::-webkit-scrollbar {
  display: none;
}
</style>
