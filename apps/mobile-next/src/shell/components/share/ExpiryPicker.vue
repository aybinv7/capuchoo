<template>
  <div class="flex flex-col gap-2">
    <span class="type-label-large text-on-surface-variant">{{ t("share.expiry.label") }}</span>
    <M3ButtonGroup variant="connected" size="s" :label="t('share.expiry.label')" class="w-full">
      <M3Button
        v-for="days in CHOICES"
        :key="days"
        toggle
        variant="tonal"
        class="min-w-0 flex-1"
        :disabled="props.disabled"
        :selected="props.modelValue === days"
        @update:selected="$event && props.modelValue !== days && choose(days)"
      >
        {{ t("share.expiry.days", { count: days }, days) }}
      </M3Button>
    </M3ButtonGroup>
  </div>
</template>

<script setup lang="ts">
const CHOICES = [1, 7, 30] as const;

/** How long a new link works. Three answers cover "today", "this week" and "this month". */
const props = defineProps<{ modelValue: number; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [days: number] }>();
const { t } = useI18n();
const haptics = useHaptics();

function choose(days: number) {
  haptics.tick();
  emit("update:modelValue", days);
}
</script>
