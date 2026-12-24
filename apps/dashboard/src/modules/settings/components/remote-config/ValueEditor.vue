<script setup lang="ts">
import { SETTING_LIMITS, type SettingShape } from "@capuchoo/core";
import { computed } from "vue";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ValueDraft } from "../../lib/remote-config/value-draft";

const FEW = 5;

const draft = defineModel<ValueDraft>({ required: true });
const props = defineProps<{ id: string; shape: SettingShape; invalid?: boolean }>();

const options = computed(() => {
  if (props.shape.kind === "boolean") {
    return [
      { value: "true", label: "On" },
      { value: "false", label: "Off" },
    ];
  }
  return (props.shape.choices ?? []).map((choice) => ({ value: choice, label: choice }));
});
const picked = computed(() => props.shape.kind === "boolean" || props.shape.kind === "choice");

function pick(value: unknown) {
  if (typeof value === "string" && value !== "") draft.value = value;
}
</script>

<template>
  <ToggleGroup
    v-if="picked && options.length <= FEW"
    :id="props.id"
    type="single"
    variant="outline"
    :model-value="draft"
    @update:model-value="pick"
  >
    <ToggleGroupItem
      v-for="option in options"
      :key="option.value"
      :value="option.value"
      class="px-4"
      >{{ option.label }}</ToggleGroupItem
    >
  </ToggleGroup>
  <NativeSelect v-else-if="picked" :id="props.id" v-model="draft">
    <NativeSelectOption v-for="option in options" :key="option.value" :value="option.value">{{
      option.label
    }}</NativeSelectOption>
  </NativeSelect>
  <Input
    v-else-if="props.shape.kind === 'integer'"
    :id="props.id"
    v-model="draft"
    inputmode="numeric"
    autocomplete="off"
    class="w-40 tabular-nums"
    :aria-invalid="props.invalid"
  />
  <Textarea
    v-else
    :id="props.id"
    v-model="draft"
    :rows="3"
    :maxlength="SETTING_LIMITS.text"
    :aria-invalid="props.invalid"
  />
</template>
