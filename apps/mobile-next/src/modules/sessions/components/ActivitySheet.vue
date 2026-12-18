<template>
  <M3BottomSheet
    :open="props.item !== null"
    :label="shown?.title ?? t('replay.activity')"
    @update:open="(open: boolean) => !open && emit('close')"
  >
    <template v-if="shown" #header>
      <div class="flex items-start gap-3 px-6 pb-3">
        <span
          class="flex size-10 shrink-0 items-center justify-center rounded-full"
          :class="ACTIVITY_TONES[shown.kind]"
          aria-hidden="true"
        >
          <component :is="ACTIVITY_ICONS[shown.kind]" class="size-5" />
        </span>
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <span class="type-label-medium text-on-surface-variant">
            {{ t(`replay.kind.${shown.kind}`) }} ·
            <span class="mono" dir="ltr">{{ formatDuration(shown.at) }}</span>
          </span>
          <span
            class="type-title-medium line-clamp-3 break-words text-on-surface"
            :dir="shown.kind === 'step' ? undefined : 'ltr'"
          >
            {{ shown.title }}
          </span>
        </div>
      </div>
    </template>

    <div v-if="shown" class="pb-4">
      <StepDetails v-if="shown.kind === 'step'" :entry="shown.entry" />
      <ConsoleDetails
        v-else-if="shown.kind === 'error' || shown.kind === 'warning'"
        :entry="shown.entry"
        :version="props.version"
        :symbolicate="props.symbolicate"
      />
      <RequestDetails v-else-if="shown.kind === 'request'" :entry="shown.entry" />
      <div v-else class="flex flex-wrap gap-2 px-6">
        <M3Chip kind="assist" :label="t('replay.copy.route')" @click="copyRoute">
          <template #icon><i-ms-content-copy-outline-rounded /></template>
        </M3Chip>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2 px-6 py-3">
        <M3Button variant="text" @click="emit('close')">{{ t("replay.sheet.close") }}</M3Button>
        <M3Button variant="filled" @click="playFromHere">
          <template #icon><i-ms-play-arrow-rounded /></template>
          {{ t("replay.sheet.playFromHere") }}
        </M3Button>
      </div>
    </template>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import { formatDuration } from "@/shared/utils/format/format";
import { useCopy } from "../composables/useCopy";
import type { ActivityItem } from "../composables/useSessionActivity";
import type { Symbolicated } from "../composables/useSourceMaps";
import { ACTIVITY_ICONS, ACTIVITY_TONES } from "./activityKinds";
import ConsoleDetails from "./ConsoleDetails.vue";
import RequestDetails from "./RequestDetails.vue";
import StepDetails from "./StepDetails.vue";

/**
 * One moment of the session in full, over the replay rather than on another page, so closing it
 * leaves the video where it was. Each kind brings its own details and what is worth copying.
 */
const props = defineProps<{
  item: ActivityItem | null;
  version: string;
  symbolicate: (stack: string) => Promise<Symbolicated>;
}>();
const emit = defineEmits<{ close: []; play: [ms: number] }>();
const { t } = useI18n();
const { copy } = useCopy();

const shown = shallowRef<ActivityItem | null>(props.item);
watch(
  () => props.item,
  (item) => {
    if (item) shown.value = item;
  },
);

function copyRoute(): void {
  if (shown.value) void copy(shown.value.title, t("replay.copy.what.route"));
}

function playFromHere(): void {
  if (!shown.value) return;
  emit("play", shown.value.at);
  emit("close");
}
</script>
