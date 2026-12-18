<template>
  <div class="flex flex-col gap-3 px-6">
    <div class="flex flex-wrap gap-2">
      <M3Chip kind="assist" :label="t('replay.copy.message')" @click="copyMessage">
        <template #icon><i-ms-content-copy-outline-rounded /></template>
      </M3Chip>
      <M3Chip
        v-if="props.entry.stack"
        kind="assist"
        :label="t('replay.copy.stack')"
        :disabled="symbolicated === null"
        @click="copyStack"
      >
        <template #icon><i-ms-code-rounded /></template>
      </M3Chip>
    </div>

    <pre
      class="mono type-body-medium m-0 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-surface-container-high p-3 text-on-surface"
      dir="ltr"
      >{{ props.entry.text }}</pre>
    <p
      v-if="props.entry.site"
      class="mono type-body-small m-0 break-all text-on-surface-variant"
      dir="ltr"
    >
      {{ props.entry.site }}
    </p>

    <template v-if="props.entry.stack">
      <div class="flex items-center gap-2">
        <span class="type-title-small flex-1 text-on-surface">{{ t("replay.stack.title") }}</span>
        <M3LoadingIndicator v-if="symbolicated === null" :label="t('replay.stack.mapping')" />
        <span v-else class="type-label-medium" :class="STATE_TONE[symbolicated.state]">
          {{ t(`replay.stack.state.${symbolicated.state}`, { version: props.version }) }}
        </span>
      </div>
      <StackFrames v-if="symbolicated" :frames="symbolicated.frames" />
    </template>
  </div>
</template>

<script setup lang="ts">
import type { ConsoleLaneEntry } from "@capuchoo/replay";
import { useCopy } from "../composables/useCopy";
import type { Symbolicated, SymbolicationState } from "../composables/useSourceMaps";
import { stackText } from "../utils/activityText";
import StackFrames from "./StackFrames.vue";

/** A logged error or warning: its full message, and its stack put back in source when a map exists. */
const props = defineProps<{
  entry: ConsoleLaneEntry;
  version: string;
  symbolicate: (stack: string) => Promise<Symbolicated>;
}>();
const { t } = useI18n();
const { copy } = useCopy();

const STATE_TONE: Record<SymbolicationState, string> = {
  none: "text-on-surface-variant",
  loading: "text-on-surface-variant",
  missing: "text-warning",
  mapped: "text-success",
  failed: "text-rec",
};

const symbolicated = shallowRef<Symbolicated | null>(null);
watch(
  () => props.entry,
  async (entry, _, onCleanup) => {
    symbolicated.value = null;
    if (!entry.stack) return;
    let stale = false;
    onCleanup(() => (stale = true));
    const result = await props.symbolicate(entry.stack);
    if (!stale) symbolicated.value = result;
  },
  { immediate: true },
);

function copyMessage(): void {
  void copy(props.entry.text, t("replay.copy.what.message"));
}

function copyStack(): void {
  const result = symbolicated.value;
  if (!result) return;
  const message = props.entry.text.split("\n", 1)[0] ?? "";
  const text =
    result.frames.length > 0 ? stackText(message, result.frames) : (props.entry.stack ?? "");
  void copy(text, t("replay.copy.what.stack"));
}
</script>
