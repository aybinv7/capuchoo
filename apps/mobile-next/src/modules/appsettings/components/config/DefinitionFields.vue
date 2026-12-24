<template>
  <div class="flex flex-col gap-6">
    <template v-if="!props.fixed">
      <M3TextField
        :model-value="draft.key"
        variant="outlined"
        :label="t('config.form.key')"
        :supporting="say(props.keyProblem) ? undefined : t('config.form.keyAbout')"
        :error="say(props.keyProblem)"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="next"
        value-dir="ltr"
        @update:model-value="patch({ key: $event.trim() })"
      />
      <section class="flex flex-col gap-3">
        <M3ButtonGroup variant="connected" size="s" class="w-full" :label="t('config.form.kind')">
          <M3Button
            v-for="kind in SETTING_KINDS"
            :key="kind"
            toggle
            class="flex-1"
            :selected="draft.kind === kind"
            @update:selected="setKind(kind)"
          >
            {{ t(`config.kind.${kind}`) }}
          </M3Button>
        </M3ButtonGroup>
        <p class="type-body-medium m-0 px-1 text-on-surface-variant">
          {{ t(`config.kindAbout.${draft.kind}`) }}
        </p>
      </section>
    </template>

    <section v-if="draft.kind === 'integer'" class="flex flex-col gap-2">
      <div class="grid grid-cols-2 gap-3">
        <M3TextField
          v-for="side in LIMITS"
          :key="side"
          :model-value="draft[side]"
          variant="outlined"
          :label="t(`config.form.${side}`)"
          autocomplete="off"
          value-dir="ltr"
          @update:model-value="patch({ [side]: $event })"
        />
      </div>
      <p
        class="type-body-small m-0 px-4"
        :class="props.shapeProblem ? 'text-error' : 'text-on-surface-variant'"
        :role="props.shapeProblem ? 'alert' : undefined"
      >
        {{ say(props.shapeProblem) ?? t("config.form.limitsAbout") }}
      </p>
    </section>

    <M3ChipField
      v-if="draft.kind === 'choice'"
      :model-value="draft.choices"
      :label="t('config.form.choices')"
      :supporting="t('config.form.choicesAbout')"
      :error="draft.choices.length > 0 ? say(props.shapeProblem) : undefined"
      :max="SETTING_LIMITS.choices"
      :validate="(choice: string) => choice.length <= SETTING_LIMITS.choice"
      :remove-label="(choice: string) => t('config.form.removeChoice', { choice })"
      @update:model-value="setChoices"
    />

    <M3TextField
      :model-value="draft.description"
      variant="outlined"
      multiline
      :rows="2"
      :label="t('config.form.description')"
      :maxlength="SETTING_LIMITS.description"
      value-dir="auto"
      @update:model-value="patch({ description: $event })"
    />
  </div>
</template>

<script setup lang="ts">
import { SETTING_KINDS, SETTING_LIMITS, type SettingKind } from "@capuchoo/core";
import { M3ChipField } from "@cavulsqa/m3e-vue";
import { firstValue, type DefinitionDraft } from "../../utils/config/definitionDraft";
import type { Words } from "../../utils/config/words";

const LIMITS = ["minimum", "maximum"] as const;

/** What a setting is. `fixed` leaves out the key and the kind, which installed apps already read. */
const draft = defineModel<DefinitionDraft>({ required: true });
const props = defineProps<{
  fixed?: boolean;
  keyProblem?: Words | null;
  shapeProblem: Words | null;
}>();
const { t } = useI18n();

const say = (words: Words | null | undefined) =>
  words ? t(words.key, words.params ?? {}) : undefined;

function patch(change: Partial<DefinitionDraft>) {
  draft.value = { ...draft.value, ...change };
}

function setKind(kind: SettingKind) {
  if (kind !== draft.value.kind) patch({ kind, value: firstValue(kind, draft.value.choices) });
}

function setChoices(choices: string[]) {
  if (props.fixed) return patch({ choices });
  const { value } = draft.value;
  patch({ choices, value: choices.includes(value) ? value : (choices[0] ?? "") });
}
</script>
