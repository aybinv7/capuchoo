<template>
  <div class="replay-stage relative flex w-full flex-col overflow-hidden bg-surface-container-low">
    <div ref="stage" class="flex min-h-0 flex-1 items-center justify-center">
      <div
        v-show="props.state === 'ready' && !backgrounded"
        dir="ltr"
        class="replay-stage__frame relative overflow-hidden rounded-xl bg-surface shadow-3"
        :style="frame"
      >
        <div ref="root" class="replay-stage__root absolute inset-0" />
      </div>

      <div v-if="message" class="flex max-w-72 flex-col items-center gap-3 px-6 text-center">
        <M3LoadingIndicator v-if="message.loading" :label="message.title" />
        <component
          :is="message.icon"
          v-else
          class="size-8 text-on-surface-variant"
          aria-hidden="true"
        />
        <span class="type-title-small text-on-surface">{{ message.title }}</span>
        <span v-if="message.text" class="type-body-small text-on-surface-variant">{{
          message.text
        }}</span>
      </div>
    </div>
    <slot />
  </div>
</template>

<script setup lang="ts">
import type { ReplayerState } from "@capuchoo/replay";
import { markRaw, type Component } from "vue";
import HiddenIcon from "~icons/material-symbols/visibility-off-outline-rounded";
import NoScreenIcon from "~icons/material-symbols/desktop-access-disabled-outline-rounded";
import BrokenIcon from "~icons/material-symbols/warning-outline-rounded";
import type { PlaybackPhase } from "../composables/useSessionPlayback";

/**
 * The recorded screen, scaled to fit whatever room the page leaves it, or why there is none:
 * loading, never recorded, the app was behind the lock screen, or the player failed. It runs under
 * the status bar; `stage` - the box the player measures - starts below it, so the frame never does.
 * The default slot draws over the whole of it.
 */
const props = defineProps<{
  state: ReplayerState;
  phase: PlaybackPhase;
  viewport: { width: number; height: number } | null;
  scale: number;
  hasScreen: boolean;
  loaded: number;
  total: number;
}>();
const { t } = useI18n();

const stage = useTemplateRef<HTMLElement>("stage");
const root = useTemplateRef<HTMLElement>("root");
defineExpose({ stage, root });

const frame = computed(() =>
  props.viewport
    ? {
        width: `${Math.round(props.viewport.width * props.scale)}px`,
        height: `${Math.round(props.viewport.height * props.scale)}px`,
        "--replay-scale": String(props.scale),
      }
    : undefined,
);
const backgrounded = computed(
  () =>
    props.state === "ready" &&
    props.viewport !== null &&
    (props.viewport.width === 0 || props.viewport.height === 0),
);

interface Message {
  loading: boolean;
  icon: Component | null;
  title: string;
  text: string | null;
}

const message = computed<Message | null>(() => {
  if (props.state === "failed")
    return {
      loading: false,
      icon: markRaw(BrokenIcon),
      title: t("replay.failed"),
      text: t("replay.failedText"),
    };
  if (!props.hasScreen)
    return {
      loading: false,
      icon: markRaw(NoScreenIcon),
      title: t("replay.noScreen"),
      text: t("replay.noScreenText"),
    };
  if (backgrounded.value)
    return {
      loading: false,
      icon: markRaw(HiddenIcon),
      title: t("replay.hidden"),
      text: t("replay.hiddenText"),
    };
  if (props.state === "ready") return null;
  if (props.phase === "failed")
    return { loading: false, icon: markRaw(BrokenIcon), title: t("replay.loadFailed"), text: null };
  const title =
    props.phase === "segments" && props.total > 0
      ? t("replay.segment", {
          current: Math.min(props.loaded + 1, props.total),
          total: props.total,
        })
      : t(props.phase === "assets" ? "replay.assets" : "replay.preparing");
  return { loading: true, icon: null, title, text: null };
});
</script>

<style scoped>
.replay-stage {
  min-height: 200px;
  padding-top: env(safe-area-inset-top);
}
.replay-stage__root :deep(.replayer-wrapper) {
  transform: scale(var(--replay-scale, 1));
  transform-origin: top left;
}
.replay-stage__root :deep(iframe) {
  border: 0;
  pointer-events: none;
}
</style>
