<template>
  <M3BottomSheet
    :open="props.item !== null"
    :label="shown?.title ?? t('replay.activity')"
    @update:open="(open: boolean) => !open && emit('close')"
  >
    <div v-if="shown" class="flex flex-col gap-6 px-6 pb-6">
      <header class="flex flex-col items-center gap-3 pt-1 text-center">
        <M3Shape
          :shape="ACTIVITY_SHAPES[shown.kind]"
          class="flex size-16 items-center justify-center"
          :class="ACTIVITY_TONES[shown.kind]"
          aria-hidden="true"
        >
          <component :is="ACTIVITY_ICONS[shown.kind]" class="size-7" />
        </M3Shape>
        <span class="type-label-large text-on-surface-variant">
          {{ t(`replay.kind.${shown.kind}`) }} ·
          <span class="mono" dir="ltr">{{ formatDuration(shown.at) }}</span>
        </span>
        <h2
          class="type-title-large m-0 line-clamp-3 max-w-full break-words text-on-surface"
          :dir="shown.kind === 'step' ? undefined : 'ltr'"
        >
          {{ shown.title }}
        </h2>
      </header>

      <M3ButtonGroup class="self-center" size="m" :label="t('replay.sheet.actions')">
        <M3IconButton
          v-for="action in actions"
          :key="action.key"
          size="m"
          variant="tonal"
          :label="action.label"
          :disabled="action.disabled"
          @click="action.run"
        >
          <component :is="action.icon" />
        </M3IconButton>
        <M3IconButton size="m" variant="tonal" :label="t('replay.share.moment')" @click="shareIt">
          <i-ms-share-outline-rounded />
        </M3IconButton>
        <M3IconButton
          size="m"
          variant="filled"
          width="wide"
          :label="t('replay.sheet.playFromHere')"
          @click="playFromHere"
        >
          <i-ms-play-arrow-rounded />
        </M3IconButton>
      </M3ButtonGroup>

      <StepDetails v-if="shown.kind === 'step'" :entry="shown.entry" />
      <ConsoleDetails
        v-else-if="shown.kind === 'error' || shown.kind === 'warning' || shown.kind === 'log'"
        :entry="shown.entry"
        :tone="shown.kind"
        :version="props.version"
        :symbolicated="symbolicated"
      />
      <RequestDetails
        v-else-if="shown.kind === 'request' || shown.kind === 'call'"
        :entry="shown.entry"
      />
      <DatabaseDetails v-else-if="shown.kind === 'change'" :entry="shown.entry" />
    </div>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import { formatDuration } from "@/shared/utils/format/format";
import { useActivityActions } from "../composables/useActivityActions";
import type { ActivityItem } from "../composables/useSessionActivity";
import { useSystemShare } from "@/shared/composables/share/useSystemShare";
import type { Symbolicated } from "../composables/useSourceMaps";
import { activityText } from "../utils/activityText";
import { ACTIVITY_ICONS, ACTIVITY_SHAPES, ACTIVITY_TONES } from "./activityKinds";
import ConsoleDetails from "./ConsoleDetails.vue";
import DatabaseDetails from "./DatabaseDetails.vue";
import RequestDetails from "./RequestDetails.vue";
import StepDetails from "./StepDetails.vue";

/**
 * One moment of the session in full, over the replay rather than on another page, so closing it
 * leaves the video where it was. Centred on the moment: its shape, when, what - then one row of
 * icon actions (copy what is worth copying, share, play from here) above the kind's own details.
 */
const props = defineProps<{
  item: ActivityItem | null;
  version: string;
  symbolicate: (stack: string) => Promise<Symbolicated>;
  /** The session in the dashboard at a moment, when the server is known. */
  link: (ms?: number) => string | undefined;
}>();
const emit = defineEmits<{ close: []; play: [ms: number] }>();
const { t } = useI18n();
const { share } = useSystemShare();

const shown = shallowRef<ActivityItem | null>(props.item);
watch(
  () => props.item,
  (item) => {
    if (item) shown.value = item;
  },
);

const symbolicated = shallowRef<Symbolicated | null>(null);
watch(
  shown,
  async (item, _, onCleanup) => {
    symbolicated.value = null;
    if (!item || (item.kind !== "error" && item.kind !== "warning" && item.kind !== "log")) return;
    if (!item.entry.stack) return;
    let stale = false;
    onCleanup(() => (stale = true));
    const result = await props.symbolicate(item.entry.stack);
    if (!stale) symbolicated.value = result;
  },
  { immediate: true },
);

const frames = computed(() => symbolicated.value?.frames ?? null);
const { actions } = useActivityActions(shown, frames);

function shareIt(): void {
  const item = shown.value;
  if (!item) return;
  void share({
    title: `${t(`replay.kind.${item.kind}`)}: ${item.title}`,
    text: activityText(item, frames.value),
    url: props.link(item.at),
  });
}

function playFromHere(): void {
  if (!shown.value) return;
  emit("play", shown.value.at);
  emit("close");
}
</script>
