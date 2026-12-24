<script setup lang="ts">
import { SETTING_LIMITS, type SettingKind } from "@capuchoo/core";
import { computed } from "vue";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  TagsInput,
  TagsInputInput,
  TagsInputItem,
  TagsInputItemDelete,
  TagsInputItemText,
} from "@/components/ui/tags-input";
import { Textarea } from "@/components/ui/textarea";
import {
  firstValue,
  keyProblem,
  shapeProblem,
  type DefinitionDraft,
} from "../../lib/remote-config/definition-draft";

const KINDS: { value: SettingKind; label: string }[] = [
  { value: "boolean", label: "On or off" },
  { value: "integer", label: "Whole number" },
  { value: "choice", label: "One of a list" },
  { value: "text", label: "Text" },
];

const draft = defineModel<DefinitionDraft>({ required: true });
const props = defineProps<{
  /** A key and a kind are given once: installed apps read one key and expect one kind. */
  fixed: boolean;
  keyFixed: boolean;
  taken: readonly string[];
}>();

const patch = (change: Partial<DefinitionDraft>) => {
  draft.value = { ...draft.value, ...change };
};
const badKey = computed(() => (props.keyFixed ? null : keyProblem(draft.value.key, props.taken)));
const badShape = computed(() => shapeProblem(draft.value));
const incomplete = computed(() => draft.value.kind === "choice" && draft.value.choices.length < 2);

function setKind(value: unknown) {
  const kind = KINDS.find((entry) => entry.value === value)?.value;
  if (kind) patch({ kind, value: firstValue(kind, draft.value.choices) });
}

function setChoices(choices: readonly unknown[]) {
  const next = choices.map(String);
  const value = next.includes(draft.value.value) ? draft.value.value : (next[0] ?? "");
  patch(props.fixed ? { choices: next } : { choices: next, value });
}
</script>

<template>
  <div class="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
    <Field :data-invalid="badKey ? true : undefined">
      <FieldLabel for="setting-key">Key</FieldLabel>
      <Input
        id="setting-key"
        :model-value="draft.key"
        class="font-mono"
        maxlength="128"
        placeholder="momentsPerDay"
        spellcheck="false"
        autocomplete="off"
        :disabled="props.keyFixed"
        @update:model-value="patch({ key: String($event) })"
      />
      <FieldError v-if="badKey">{{ badKey }}</FieldError>
    </Field>
    <Field>
      <FieldLabel for="setting-kind">Kind</FieldLabel>
      <NativeSelect
        id="setting-kind"
        :model-value="draft.kind"
        :disabled="props.fixed"
        @update:model-value="setKind"
      >
        <NativeSelectOption v-for="kind in KINDS" :key="kind.value" :value="kind.value">{{
          kind.label
        }}</NativeSelectOption>
      </NativeSelect>
    </Field>
  </div>

  <Field v-if="draft.kind === 'integer'" :data-invalid="badShape ? true : undefined">
    <div class="grid grid-cols-2 gap-4">
      <div class="space-y-2">
        <FieldLabel for="setting-minimum">Least</FieldLabel>
        <Input
          id="setting-minimum"
          :model-value="draft.minimum"
          inputmode="numeric"
          placeholder="no limit"
          @update:model-value="patch({ minimum: String($event) })"
        />
      </div>
      <div class="space-y-2">
        <FieldLabel for="setting-maximum">Most</FieldLabel>
        <Input
          id="setting-maximum"
          :model-value="draft.maximum"
          inputmode="numeric"
          placeholder="no limit"
          @update:model-value="patch({ maximum: String($event) })"
        />
      </div>
    </div>
    <FieldError v-if="badShape">{{ badShape }}</FieldError>
  </Field>

  <Field v-if="draft.kind === 'choice'" :data-invalid="badShape && !incomplete ? true : undefined">
    <FieldLabel for="setting-choices">Choices</FieldLabel>
    <TagsInput
      :model-value="draft.choices"
      :max="SETTING_LIMITS.choices"
      add-on-blur
      add-on-paste
      @update:model-value="setChoices"
    >
      <TagsInputItem v-for="choice in draft.choices" :key="choice" :value="choice">
        <TagsInputItemText />
        <TagsInputItemDelete />
      </TagsInputItem>
      <TagsInputInput id="setting-choices" placeholder="Type one, then Enter" />
    </TagsInput>
    <FieldError v-if="badShape && !incomplete">{{ badShape }}</FieldError>
    <FieldDescription v-else-if="incomplete">At least two.</FieldDescription>
  </Field>

  <Field>
    <FieldLabel for="setting-description">What it changes</FieldLabel>
    <Textarea
      id="setting-description"
      :model-value="draft.description"
      :rows="2"
      :maxlength="SETTING_LIMITS.description"
      placeholder="How many Moments a person may share in a day"
      @update:model-value="patch({ description: String($event) })"
    />
  </Field>
</template>
