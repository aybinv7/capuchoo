<template>
  <ol
    class="m-0 flex list-none flex-col divide-y divide-outline-variant overflow-hidden rounded-xl bg-surface-container p-0"
    dir="ltr"
  >
    <li v-for="(frame, index) in visible" :key="index" class="flex flex-col gap-1 px-4 py-3">
      <span class="flex items-center gap-2">
        <span
          class="size-2 shrink-0 rounded-full"
          :class="frame.original ? 'bg-success' : 'bg-outline'"
          aria-hidden="true"
        />
        <span class="mono type-label-large break-all text-on-surface">
          {{ frame.original?.name ?? frame.fn ?? t("replay.stack.anonymous") }}
        </span>
      </span>
      <span class="mono type-body-small break-all ps-4 text-on-surface-variant">
        {{ where(frame) }}
      </span>
      <pre
        v-if="frame.original?.context"
        class="mono type-body-small m-0 mt-1 overflow-x-auto rounded-md bg-surface-container-lowest py-2"
      ><code><span
          v-for="(line, offset) in frame.original.context.lines"
          :key="offset"
          class="block whitespace-pre px-3"
          :class="frame.original.context.start + offset === frame.original.line ? 'bg-rec-container text-on-rec-container' : 'text-on-surface-variant'"
        >{{ String(frame.original.context.start + offset).padStart(4) }}  {{ line }}</span></code></pre>
    </li>
  </ol>
  <M3Button
    v-if="hidden > 0"
    variant="text"
    size="s"
    class="self-center"
    @click="showLibraries = !showLibraries"
  >
    <template #icon>
      <i-ms-unfold-less-rounded v-if="showLibraries" />
      <i-ms-unfold-more-rounded v-else />
    </template>
    {{
      showLibraries
        ? t("replay.stack.hideLibraries")
        : t("replay.stack.showLibraries", { count: hidden }, hidden)
    }}
  </M3Button>
</template>

<script setup lang="ts">
import type { ResolvedFrame } from "@capuchoo/replay";

/**
 * A stack, frame by frame: the app's own frames in its sources with the lines around the one that
 * ran, the framework's and the browser's folded away until asked for - they are rarely the cause.
 */
const props = defineProps<{ frames: readonly ResolvedFrame[] }>();
const { t } = useI18n();
const showLibraries = ref(false);

const own = computed(() => props.frames.filter((frame) => !frame.library));
const hidden = computed(() =>
  own.value.length === 0 ? 0 : props.frames.length - own.value.length,
);
const visible = computed(() =>
  showLibraries.value || own.value.length === 0 ? props.frames : own.value,
);

function where(frame: ResolvedFrame): string {
  if (frame.original)
    return `${frame.original.source}:${frame.original.line}:${frame.original.column}`;
  if (frame.url === null) return t("replay.stack.native");
  return `${frame.url}:${frame.line ?? "?"}:${frame.column ?? "?"}`;
}
</script>
