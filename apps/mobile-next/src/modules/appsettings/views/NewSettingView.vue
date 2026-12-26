<template>
  <AppPage :title="t('config.add')" :subtitle="app?.name" name="app-new-setting" back>
    <form class="flex flex-col gap-6 px-4 pb-10" novalidate @submit.prevent="add">
      <div class="flex flex-col gap-6" :inert="form.busy.value || undefined">
        <DefinitionFields
          v-model="form.draft.value"
          :key-problem="form.problems.value.key"
          :shape-problem="form.problems.value.shape"
        />
        <section
          v-if="form.draft.value.kind !== 'choice' || form.draft.value.choices.length > 0"
          class="flex flex-col gap-3"
        >
          <h2 class="type-title-small-emphasized m-0 px-2 text-primary">
            {{ t("config.default") }}
          </h2>
          <ValueControl
            v-model="form.draft.value.value"
            :shape="form.shape.value"
            :label="t('config.default')"
            :problem="valueProblem"
          />
          <p class="type-body-small m-0 px-2 text-on-surface-variant">
            {{ t("config.form.effect") }}
          </p>
        </section>
        <PhraseField
          v-if="form.phrase.value !== null"
          v-model="form.typed.value"
          :phrase="form.phrase.value"
        />
      </div>
      <RefusalNote v-if="form.message.value" :message="form.message.value" />
      <M3Button type="submit" size="m" class="w-full" :disabled="!form.ready.value">
        <M3LoadingIndicator v-if="form.busy.value" :label="t('config.saving')" class="size-6" />
        <span v-else>{{ t("config.form.add") }}</span>
      </M3Button>
    </form>
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import DefinitionFields from "../components/config/DefinitionFields.vue";
import PhraseField from "@/shared/components/confirm/PhraseField.vue";
import RefusalNote from "@/shared/components/confirm/RefusalNote.vue";
import ValueControl from "../components/config/ValueControl.vue";
import { useNewSetting } from "../composables/config/useNewSetting";
import { useRemoteConfig } from "../composables/config/useRemoteConfig";
import { useSettingPage } from "../composables/config/useSettingPage";

/** Adding a setting: what it is, what phones get by default, and production's word for it. */
const props = defineProps<{ f7router: Router.Router }>();
const { t } = useI18n();
const config = useRemoteConfig();
const app = config.app;
const form = useNewSetting({
  taken: () => config.settings.value.map((setting) => setting.key),
  channels: () => config.channels.value,
});
const page = useSettingPage({
  dirty: () => form.dirty.value,
  save: form.save,
  leave: () => props.f7router.back(),
});
const valueProblem = computed(() => {
  const words = form.problems.value.value;
  return words ? t(words.key, words.params ?? {}) : undefined;
});

function add() {
  if (form.ready.value) void page.submit(t("config.form.added", { key: form.draft.value.key }));
}
</script>
