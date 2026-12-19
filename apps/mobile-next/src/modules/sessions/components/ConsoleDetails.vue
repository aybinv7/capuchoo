<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col gap-2 rounded-xl p-4" :class="TONE[props.tone]">
      <pre
        class="mono type-body-medium m-0 max-h-44 overflow-auto whitespace-pre-wrap break-words"
        dir="ltr"
        >{{ props.entry.text }}</pre>
      <span
        v-if="props.entry.site"
        class="mono type-label-medium flex items-center gap-1.5 break-all opacity-80"
        dir="ltr"
      >
        <i-ms-location-on-outline-rounded class="size-4 shrink-0" aria-hidden="true" />
        {{ props.entry.site }}
      </span>
    </div>

    <section
      v-if="props.entry.stack"
      class="flex flex-col gap-3"
      :aria-label="t('replay.stack.title')"
    >
      <div class="flex items-center gap-2">
        <span class="type-title-small flex-1 text-on-surface">{{ t("replay.stack.title") }}</span>
        <M3LoadingIndicator v-if="props.symbolicated === null" :label="t('replay.stack.mapping')" />
        <span
          v-else
          class="type-label-medium flex items-center gap-1 rounded-full px-3 py-1"
          :class="STATE_TONE[props.symbolicated.state]"
        >
          {{ t(`replay.stack.state.${props.symbolicated.state}`, { version: props.version }) }}
        </span>
      </div>
      <StackFrames v-if="props.symbolicated" :frames="props.symbolicated.frames" />
    </section>
  </div>
</template>

<script setup lang="ts">
import type { ConsoleLaneEntry } from "@capuchoo/replay";
import type { Symbolicated, SymbolicationState } from "../composables/useSourceMaps";
import StackFrames from "./StackFrames.vue";

/**
 * A logged error or warning: its full message on its kind's colour, where it was logged from, and
 * its stack put back in source when the version's maps were uploaded - with a pill that says
 * which, so a minified frame is never mistaken for the source.
 */
const props = defineProps<{
  entry: ConsoleLaneEntry;
  tone: "error" | "warning" | "log";
  version: string;
  symbolicated: Symbolicated | null;
}>();
const { t } = useI18n();

const TONE: Record<"error" | "warning" | "log", string> = {
  error: "bg-rec-container text-on-rec-container",
  warning: "bg-warning-container text-on-warning-container",
  log: "bg-surface-container text-on-surface",
};

const STATE_TONE: Record<SymbolicationState, string> = {
  none: "bg-surface-container-highest text-on-surface-variant",
  loading: "bg-surface-container-highest text-on-surface-variant",
  missing: "bg-warning-container text-on-warning-container",
  mapped: "bg-success-container text-on-success-container",
  failed: "bg-rec-container text-on-rec-container",
};
</script>
