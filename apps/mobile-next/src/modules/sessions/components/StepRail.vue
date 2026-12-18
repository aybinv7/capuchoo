<template>
  <section class="step-rail relative" :aria-label="t('replay.activity')">
    <div
      v-if="props.items.length > 0"
      ref="rail"
      class="step-rail__scroller h-full overflow-y-auto px-3"
    >
      <StepRailRow
        v-for="(item, index) in props.items"
        :key="item.id"
        :item="item"
        :index="index"
        :current="index === props.current"
        :distance="distanceOf(index)"
        @activate="activate(item, index)"
      />
    </div>
    <p
      v-else
      class="type-body-medium m-0 flex h-full items-center justify-center px-6 text-on-surface-variant"
    >
      {{ t("replay.quiet") }}
    </p>
    <M3Chip
      v-if="!follow.following.value && props.items.length > 0"
      kind="assist"
      elevated
      class="step-rail__follow"
      :label="t('replay.rail.follow')"
      @click="follow.resume"
    >
      <template #icon><i-ms-my-location-outline-rounded /></template>
    </M3Chip>
  </section>
</template>

<script setup lang="ts">
import type { ActivityItem } from "../composables/useSessionActivity";
import { useRailFollow } from "../composables/useRailFollow";
import StepRailRow from "./StepRailRow.vue";

/**
 * What happened, kept in step with the video on a dial about three rows tall: the playhead's moment
 * in the middle, the ones before and after turning away around it, so the screen keeps the room and
 * the context still reads without scrolling the page. A tap on another moment jumps there; a tap on
 * the current one opens its details.
 */
const props = defineProps<{
  items: readonly ActivityItem[];
  current: number;
  playing: boolean;
}>();
const emit = defineEmits<{ seek: [ms: number]; open: [item: ActivityItem] }>();
const { t } = useI18n();

const rail = useTemplateRef<HTMLElement>("rail");
const follow = useRailFollow({
  rail,
  current: toRef(() => props.current),
  playing: toRef(() => props.playing),
});

function distanceOf(index: number): number {
  return props.current < 0 ? Math.min(index + 1, 4) : Math.min(Math.abs(index - props.current), 4);
}

function activate(item: ActivityItem, index: number): void {
  if (index === props.current) emit("open", item);
  else emit("seek", item.at);
  follow.resume();
}

defineExpose({ resume: follow.resume });
</script>

<style scoped>
.step-rail {
  --rail-height: 184px;
  height: var(--rail-height);
}
.step-rail__scroller {
  padding-block: calc(var(--rail-height) / 2 - 22px);
  perspective: 480px;
  overscroll-behavior: contain;
  scrollbar-width: none;
  mask-image: linear-gradient(to bottom, transparent, black 26%, black 74%, transparent);
}
.step-rail__scroller::-webkit-scrollbar {
  display: none;
}
.step-rail__follow {
  position: absolute;
  inset-block-start: 4px;
  inset-inline-end: 16px;
}
</style>
