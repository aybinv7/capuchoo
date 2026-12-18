<template>
  <section class="flex flex-col gap-3 rounded-xl bg-surface-container-low p-4">
    <div v-if="props.live" class="flex items-center gap-3">
      <span class="live-switch__pulse size-2.5 rounded-full bg-live" aria-hidden="true" />
      <span class="type-title-small flex-1 text-on-surface">
        {{ t("live.until", { time: formatDuration(props.remainingMs) }) }}
      </span>
      <M3Button
        v-if="props.canSwitch"
        variant="tonal"
        size="s"
        :disabled="props.pending"
        @click="emit('go', null)"
      >
        <template #icon><i-ms-stop-rounded /></template>
        {{ t("live.stop") }}
      </M3Button>
    </div>
    <template v-else-if="props.canSwitch">
      <span class="type-label-large text-on-surface-variant">{{ t("live.goLive") }}</span>
      <div class="flex flex-wrap gap-2">
        <M3Chip
          v-for="minutes in LIVE_MINUTES"
          :key="minutes"
          kind="assist"
          :label="t('live.minutes', { count: minutes })"
          :disabled="props.pending"
          @click="emit('go', minutes)"
        />
      </div>
    </template>
    <p v-else class="type-body-medium text-on-surface-variant">{{ t("live.offViewer") }}</p>
  </section>
</template>

<script setup lang="ts">
import { formatDuration } from "@/shared/utils/format/format";
import { LIVE_MINUTES } from "../composables/useDeviceLiveSwitch";

/** The device's live window: how long it has left and the switch, or the durations to start one. */
const props = defineProps<{
  live: boolean;
  remainingMs: number;
  canSwitch: boolean;
  pending: boolean;
}>();
const emit = defineEmits<{ go: [minutes: number | null] }>();
const { t } = useI18n();
</script>

<style scoped>
.live-switch__pulse {
  animation: live-switch-pulse 1.6s ease-in-out infinite;
}
@keyframes live-switch-pulse {
  50% {
    opacity: 0.35;
  }
}
@media (prefers-reduced-motion: reduce) {
  .live-switch__pulse {
    animation: none;
  }
}
</style>
