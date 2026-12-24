<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-start gap-2">
      <M3IconButton
        variant="tonal"
        class="mt-2"
        :label="t('config.number.less')"
        :disabled="less === null"
        @click="move(less)"
      >
        <i-ms-remove-rounded />
      </M3IconButton>
      <div class="min-w-0 flex-1">
        <M3TextField
          v-model="draft"
          variant="outlined"
          :label="props.label"
          :supporting="props.problem ? undefined : props.supporting"
          :error="props.problem"
          :inputmode="keyboardFor(props.shape.minimum)"
          autocomplete="off"
          enterkeyhint="done"
          value-dir="ltr"
        />
      </div>
      <M3IconButton
        variant="tonal"
        class="mt-2"
        :label="t('config.number.more')"
        :disabled="more === null"
        @click="move(more)"
      >
        <i-ms-add-rounded />
      </M3IconButton>
    </div>
    <M3Slider
      v-if="slider"
      :model-value="slider.value"
      :label="props.label"
      :min="slider.min"
      :max="slider.max"
      size="s"
      @update:model-value="draft = String($event)"
    />
  </div>
</template>

<script setup lang="ts">
import type { SettingShape } from "@capuchoo/core";
import { keyboardFor, sliderOf, stepped } from "../../utils/config/numberDraft";

/** A whole number: typed, stepped by one, or slid when both limits are close enough to aim at. */
const props = defineProps<{
  shape: SettingShape;
  label: string;
  supporting?: string;
  problem?: string;
}>();
const draft = defineModel<string>({ required: true });
const { t } = useI18n();

const less = computed(() => stepped(props.shape, draft.value, -1));
const more = computed(() => stepped(props.shape, draft.value, 1));
const slider = computed(() => sliderOf(props.shape, draft.value));

function move(next: string | null) {
  if (next !== null) draft.value = next;
}
</script>
