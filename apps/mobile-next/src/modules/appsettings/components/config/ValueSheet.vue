<template>
  <M3BottomSheet
    :open="editor.open.value"
    :label="t('config.change', { key: setting?.key ?? '' })"
    :dismissible="!editor.busy.value"
    @update:open="!$event && editor.close()"
  >
    <template #header>
      <div class="flex min-h-12 flex-col justify-center gap-1">
        <h2 class="mono type-title-large m-0 truncate text-on-surface" dir="ltr">
          {{ setting?.key }}
        </h2>
        <span class="type-body-medium flex items-center gap-2 text-on-surface-variant">
          <template v-if="editor.channel.value !== null">
            <EnvironmentTag :environment="environment" />
            <span class="mono truncate" dir="ltr">{{ editor.channel.value }}</span>
          </template>
          <template v-else>{{ t("config.defaultAbout") }}</template>
        </span>
      </div>
    </template>

    <div
      v-if="setting"
      class="flex flex-col gap-5 px-6 pt-1"
      :inert="editor.busy.value || undefined"
    >
      <M3ButtonGroup
        v-if="editor.channel.value !== null && editor.isOwn.value"
        variant="connected"
        size="s"
        class="w-full"
        :label="t('config.source')"
      >
        <M3Button
          v-for="source in SOURCES"
          :key="source"
          toggle
          class="flex-1"
          :selected="editor.follows.value === (source === 'follows')"
          @update:selected="editor.follows.value = source === 'follows'"
        >
          {{ t(`config.${source}`) }}
        </M3Button>
      </M3ButtonGroup>

      <ValueControl
        v-if="!editor.follows.value"
        v-model="editor.draft.value"
        :shape="setting"
        :label="t('config.valueLabel')"
        :problem="problem"
      />
      <p
        v-if="editor.channel.value !== null && !editor.isOwn.value"
        class="type-body-small m-0 text-on-surface-variant"
      >
        {{ t("config.startsOwn") }}
      </p>

      <EffectList
        v-if="editor.preview.value && !editor.preview.value.same"
        :effects="editor.preview.value.effects"
        :kept="editor.preview.value.kept"
      />
      <PhraseField
        v-if="editor.phrase.value !== null"
        v-model="editor.typed.value"
        :phrase="editor.phrase.value"
      />
      <RefusalNote v-if="editor.message.value" :message="editor.message.value" />
    </div>
    <p v-else class="type-body-medium m-0 px-6 text-on-surface-variant">
      {{ t("config.gone.text") }}
    </p>

    <template v-if="setting" #footer>
      <M3Button size="m" class="w-full" :disabled="!editor.ready.value" @click="editor.save">
        <M3LoadingIndicator v-if="editor.busy.value" :label="t('config.saving')" class="size-6" />
        <span v-else>
          {{ t(editor.phrase.value === null ? "config.save" : "config.saveProduction") }}
        </span>
      </M3Button>
    </template>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import type { SettingChannel } from "@capuchoo/core";
import type { AppSetting } from "@/domains/appSettings/appSettings.mappers";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import { useValueEditor, type ValueTarget } from "../../composables/config/useValueEditor";
import EffectList from "./EffectList.vue";
import PhraseField from "@/shared/components/confirm/PhraseField.vue";
import RefusalNote from "@/shared/components/confirm/RefusalNote.vue";
import ValueControl from "./ValueControl.vue";

const SOURCES = ["ownValue", "follows"] as const;

/**
 * Changing one value, the default or one channel's: the control for its kind, then who gets what
 * once it is saved, then the words production asks for when it is among them.
 */
const target = defineModel<ValueTarget | null>("target", { required: true });
const props = defineProps<{
  settings: readonly AppSetting[];
  channels: readonly SettingChannel[];
}>();
const { t } = useI18n();
const editor = useValueEditor({
  target,
  settings: () => props.settings,
  channels: () => props.channels,
});
const setting = editor.setting;
const environment = computed(
  () =>
    props.channels.find((channel) => channel.name === editor.channel.value)?.environment ?? null,
);
const problem = computed(() => {
  const words = editor.problem.value;
  return words ? t(words.key, words.params ?? {}) : undefined;
});
</script>
