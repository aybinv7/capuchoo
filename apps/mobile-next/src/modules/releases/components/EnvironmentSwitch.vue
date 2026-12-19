<template>
  <div class="px-4 pt-3 pb-2">
    <M3ButtonGroup variant="connected" size="s" :label="t('builds.environment')" class="w-full">
      <M3Button
        v-for="option in props.options"
        :key="option.key"
        toggle
        variant="tonal"
        class="min-w-0 flex-1"
        :selected="props.modelValue === option.key"
        @update:selected="$event && props.modelValue !== option.key && choose(option.key)"
      >
        <span class="flex min-w-0 items-center gap-1.5">
          <span
            class="size-2 shrink-0 rounded-full"
            :class="ENVIRONMENT_DOTS[option.key]"
            aria-hidden="true"
          />
          <span class="truncate">{{ t(`environments.${option.key}`) }}</span>
          <span class="mono type-label-small opacity-70" dir="ltr">{{ option.count }}</span>
        </span>
      </M3Button>
    </M3ButtonGroup>
  </div>
</template>

<script setup lang="ts">
import type { FlavourCount } from "../composables/useBuildList";
import type { FlavourKey } from "../composables/useFlavours";
import { ENVIRONMENT_DOTS } from "../utils/environment";

/**
 * The environment a release history is read in, pinned under the app bar. It decides every row
 * below it, so it is a full-width control rather than a filter chip, and each segment carries the
 * colour the environment wears everywhere else in the app.
 */
const props = defineProps<{ options: readonly FlavourCount[]; modelValue: FlavourKey | null }>();
const emit = defineEmits<{ "update:modelValue": [FlavourKey] }>();
const { t } = useI18n();
const haptics = useHaptics();

function choose(key: FlavourKey) {
  haptics.tick();
  emit("update:modelValue", key);
}
</script>
