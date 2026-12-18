<template>
  <button
    v-ripple
    type="button"
    class="step-row rounded-lg"
    :class="
      props.current ? ['step-row--current', ACTIVITY_CURRENT[props.item.kind]] : 'text-on-surface'
    "
    :style="{ '--step-distance': props.distance }"
    :data-index="props.index"
    :aria-current="props.current ? 'step' : undefined"
    :aria-label="label"
    @click="emit('activate')"
  >
    <span
      class="step-row__badge rounded-full"
      :class="ACTIVITY_TONES[props.item.kind]"
      aria-hidden="true"
    >
      <component :is="ACTIVITY_ICONS[props.item.kind]" />
    </span>
    <span class="flex min-w-0 flex-1 flex-col text-start">
      <span
        :class="
          props.current ? 'type-title-small line-clamp-2 break-words' : 'type-body-medium truncate'
        "
        :dir="props.item.kind === 'step' ? undefined : 'ltr'"
      >
        {{ props.item.title }}
      </span>
      <span
        v-if="props.current && props.item.detail"
        class="type-body-small mono truncate opacity-80"
        dir="ltr"
      >
        {{ props.item.detail }}
      </span>
    </span>
    <span class="mono type-label-small shrink-0 opacity-80" dir="ltr">
      {{ formatDuration(props.item.at) }}
    </span>
    <i-ms-chevron-right-rounded
      v-if="props.current"
      class="size-5 shrink-0 rtl:-scale-x-100"
      aria-hidden="true"
    />
  </button>
</template>

<script setup lang="ts">
import { formatDuration } from "@/shared/utils/format/format";
import type { ActivityItem } from "../composables/useSessionActivity";
import { ACTIVITY_CURRENT, ACTIVITY_ICONS, ACTIVITY_TONES } from "./activityKinds";

/**
 * One moment on the step dial. The playhead's row opens up - its kind's surface, a second line, a
 * chevron that says a tap shows more - and the rest turn away with their distance from the middle.
 */
const props = defineProps<{
  item: ActivityItem;
  index: number;
  current: boolean;
  /** Rows between this one and the playhead's; drives how far it recedes. */
  distance: number;
}>();
const emit = defineEmits<{ activate: [] }>();
const { t } = useI18n();

const label = computed(
  () =>
    `${props.item.title}, ${formatDuration(props.item.at)}. ${
      props.current ? t("replay.rail.openDetails") : t("replay.rail.jump")
    }`,
);
</script>

<style scoped>
.step-row {
  display: flex;
  width: 100%;
  min-height: 44px;
  align-items: center;
  gap: 12px;
  padding: 6px 16px;
  opacity: max(0.36, calc(1 - var(--step-distance) * 0.2));
  transition:
    opacity var(--md-sys-motion-spring-fast-effects-duration)
      var(--md-sys-motion-spring-fast-effects),
    background-color var(--md-sys-motion-spring-fast-effects-duration)
      var(--md-sys-motion-spring-fast-effects),
    padding var(--md-sys-motion-spring-fast-spatial-duration)
      var(--md-sys-motion-spring-fast-spatial);
}
.step-row--current {
  opacity: 1;
  padding-block: 12px;
}
/*
 * The dial: each row turns with where it sits in the rail's scrollport, through a scroll-driven
 * timeline, so it follows a finger at the compositor's rate with no script per frame. A WebView
 * without scroll timelines keeps the flat fade above.
 */
@supports (animation-timeline: view()) {
  .step-row {
    animation: step-dial linear both;
    animation-timeline: view();
  }
}
@keyframes step-dial {
  0% {
    opacity: 0.2;
    transform: rotateX(-58deg) scale(0.84);
  }
  50% {
    opacity: 1;
    transform: none;
  }
  100% {
    opacity: 0.2;
    transform: rotateX(58deg) scale(0.84);
  }
}
@media (prefers-reduced-motion: reduce) {
  @keyframes step-dial {
    0%,
    100% {
      opacity: 0.35;
    }
    50% {
      opacity: 1;
    }
  }
}
.step-row__badge {
  display: flex;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
}
.step-row__badge :deep(svg) {
  width: 16px;
  height: 16px;
}
</style>
