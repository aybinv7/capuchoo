<template>
  <section class="step-rail flex flex-col" :aria-label="t('replay.activity')">
    <header class="step-rail__header flex shrink-0 items-center gap-2 ps-6 pe-3">
      <span class="type-label-large flex-1 text-on-surface-variant">{{
        t("replay.activity")
      }}</span>
      <M3Button
        v-if="!follow.following.value && props.items.length > 0"
        variant="text"
        size="xs"
        @click="follow.resume"
      >
        <template #icon><i-ms-my-location-outline-rounded /></template>
        {{ t("replay.rail.follow") }}
      </M3Button>
      <span
        v-else-if="props.items.length > 0"
        class="mono type-label-medium pe-3 text-on-surface-variant"
        dir="ltr"
      >
        {{ position }}
      </span>
    </header>
    <div
      v-if="props.items.length > 0"
      ref="rail"
      class="step-rail__scroller min-h-0 flex-1 overflow-y-auto px-3"
    >
      <StepRailRow
        v-for="(item, index) in props.items"
        :key="item.id"
        :item="item"
        :index="index"
        :current="index === props.current"
        :distance="distanceOf(index)"
        @activate="emit('open', item)"
      />
    </div>
    <p
      v-else
      class="type-body-medium m-0 flex min-h-0 flex-1 items-center justify-center px-6 text-on-surface-variant"
    >
      {{ t("replay.quiet") }}
    </p>
  </section>
</template>

<script setup lang="ts">
import type { ActivityItem } from "../composables/useSessionActivity";
import { useRailFollow } from "../composables/useRailFollow";
import StepRailRow from "./StepRailRow.vue";

/**
 * What happened, kept in step with the video on a dial: the playhead's moment in the middle, the
 * ones before and after turning away around it, so the context reads without scrolling the page.
 * Any row opens its details; jumping is the sheet's to do, so reading never moves the video. Its
 * controls sit in a header of their own - floating over the dial, they caught the taps meant for it.
 */
const props = defineProps<{
  items: readonly ActivityItem[];
  current: number;
  playing: boolean;
}>();
const emit = defineEmits<{ open: [item: ActivityItem] }>();
const { t } = useI18n();

const rail = useTemplateRef<HTMLElement>("rail");
const follow = useRailFollow({
  rail,
  current: toRef(() => props.current),
  playing: toRef(() => props.playing),
});

const position = computed(() => `${props.current + 1} / ${props.items.length}`);

function distanceOf(index: number): number {
  return props.current < 0 ? Math.min(index + 1, 4) : Math.min(Math.abs(index - props.current), 4);
}

defineExpose({ resume: follow.resume });
</script>

<style scoped>
.step-rail {
  --rail-height: clamp(232px, 32dvh, 300px);
  --rail-header: 40px;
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
