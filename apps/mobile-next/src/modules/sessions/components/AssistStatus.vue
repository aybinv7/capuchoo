<template>
  <div
    v-if="props.phase !== 'live' || !props.showing"
    class="absolute inset-0 m-auto flex h-fit w-[min(320px,calc(100%-2rem))] flex-col items-center gap-3 rounded-xl bg-surface-container-high p-6 text-center shadow-3"
    role="status"
  >
    <template v-if="props.phase === 'ended'">
      <M3Shape
        shape="cookie4Sided"
        class="flex size-12 items-center justify-center bg-surface-container-highest"
      >
        <i-ms-headset-mic-outline-rounded class="size-6 text-on-surface-variant" />
      </M3Shape>
      <span class="type-title-medium text-on-surface">{{ t("assist.phase.ended") }}</span>
      <span v-if="outcome" class="type-body-medium text-on-surface-variant">{{ outcome }}</span>
      <M3Button variant="tonal" @click="emit('again')">
        <template #icon><i-ms-refresh-rounded /></template>
        {{ t("assist.again") }}
      </M3Button>
    </template>
    <template v-else>
      <M3LoadingIndicator :label="t(`assist.phase.${props.phase}`)" />
      <span class="type-title-medium text-on-surface">{{ t(`assist.phase.${props.phase}`) }}</span>
      <template v-if="props.phase === 'waiting'">
        <span class="type-body-medium text-on-surface-variant">{{ t("assist.waitingText") }}</span>
        <span v-if="remaining !== null" class="type-label-medium mono text-on-surface-variant">
          {{ t("assist.lapses", { seconds: remaining }) }}
        </span>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { AssistOutcome, AssistPhase } from "@capuchoo/replay";
import { useIntervalFn } from "@vueuse/core";
import { useAssistTexts } from "../composables/useAssistTexts";

/** Where the session stands until the screen shows, and how it ended once it has. */
const props = defineProps<{
  phase: AssistPhase;
  showing: boolean;
  inviteExpiresAt: string | null;
  outcome: AssistOutcome | null;
}>();
const emit = defineEmits<{ again: [] }>();
const { t } = useI18n();
const texts = useAssistTexts();

const now = ref(Date.now());
const { pause, resume } = useIntervalFn(() => (now.value = Date.now()), 1000, { immediate: false });
watch(
  () => props.phase,
  (phase) => (phase === "waiting" ? resume() : pause()),
  { immediate: true },
);

const remaining = computed(() =>
  props.inviteExpiresAt
    ? Math.max(0, Math.round((Date.parse(props.inviteExpiresAt) - now.value) / 1000))
    : null,
);
const outcome = computed(() => (props.outcome ? texts.outcomeText(props.outcome) : null));
</script>
