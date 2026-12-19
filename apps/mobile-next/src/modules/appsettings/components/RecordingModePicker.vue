<template>
  <div class="flex flex-col gap-3">
    <M3ButtonGroup variant="connected" size="m" :label="t('recording.mode.label')" class="w-full">
      <M3Button
        v-for="mode in MODES"
        :key="mode"
        toggle
        class="flex-1"
        :selected="props.modelValue === mode"
        :disabled="props.disabled"
        @update:selected="$event && props.modelValue !== mode && emit('update:modelValue', mode)"
      >
        {{ t(`recording.mode.${mode}`) }}
      </M3Button>
    </M3ButtonGroup>
    <p class="type-body-medium m-0 px-1 text-on-surface-variant">
      {{ t(`recording.mode.about.${props.modelValue}`) }}
    </p>
  </div>
</template>

<script setup lang="ts">
import type { RecordingMode } from "@capuchoo/core";

const MODES = ["off", "buffer", "session"] as const;

/**
 * What every device records by default, as one connected choice. Live is left out on purpose: an
 * app-wide live stream from a phone in a pocket is a mistake, and live stays a per-device act.
 * A layer already live (set on the dashboard) shows none selected, with its explanation.
 */
const props = defineProps<{ modelValue: RecordingMode; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [mode: RecordingMode] }>();
const { t } = useI18n();
</script>
