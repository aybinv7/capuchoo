<template>
  <M3List v-if="props.shape.kind === 'boolean'" variant="segmented" :label="props.label">
    <M3ListItem :headline="t(on ? 'config.value.on' : 'config.value.off')">
      <template #action><M3Switch v-model="on" icons :label="props.label" /></template>
    </M3ListItem>
  </M3List>
  <NumberControl
    v-else-if="props.shape.kind === 'integer'"
    v-model="draft"
    :shape="props.shape"
    :label="props.label"
    :supporting="about"
    :problem="props.problem"
  />
  <ChoiceControl
    v-else-if="props.shape.kind === 'choice'"
    v-model="draft"
    :choices="props.shape.choices ?? []"
    :label="props.label"
  />
  <M3TextField
    v-else
    v-model="draft"
    variant="outlined"
    multiline
    :rows="3"
    :label="props.label"
    :error="props.problem"
    :maxlength="SETTING_LIMITS.text"
    value-dir="auto"
  />
</template>

<script setup lang="ts">
import { SETTING_LIMITS, type SettingShape } from "@capuchoo/core";
import { shapeWords } from "../../utils/config/shapeWords";
import ChoiceControl from "./ChoiceControl.vue";
import NumberControl from "./NumberControl.vue";

/** The control a kind of value is changed with: a switch, a number, a list to pick from, a text. */
const props = defineProps<{ shape: SettingShape; label: string; problem?: string }>();
const draft = defineModel<string>({ required: true });
const { t } = useI18n();

const on = computed({
  get: () => draft.value === "true",
  set: (value) => {
    draft.value = String(value);
  },
});
const about = computed(() => {
  const words = shapeWords(props.shape);
  return t(words.key, words.params ?? {});
});
</script>
