<template>
  <M3BottomSheet
    v-model:open="open"
    :label="t('config.delete.title', { key: props.setting.key })"
    :dismissible="!writes.busy.value"
  >
    <template #header>
      <h2 class="type-title-large m-0 break-words text-on-surface">
        {{ t("config.delete.title", { key: props.setting.key }) }}
      </h2>
    </template>
    <div class="flex flex-col gap-5 px-6" :inert="writes.busy.value || undefined">
      <p class="type-body-medium m-0 text-on-surface-variant">{{ t("config.delete.text") }}</p>
      <EffectList :effects="effects" />
      <PhraseField v-if="phrase !== null" v-model="typed" :phrase="phrase" />
      <RefusalNote v-if="writes.message.value" :message="writes.message.value" />
    </div>
    <template #footer>
      <M3Button
        size="m"
        class="delete-setting w-full"
        :disabled="writes.busy.value || (phrase !== null && typed.trim() !== phrase)"
        @click="remove"
      >
        <M3LoadingIndicator v-if="writes.busy.value" :label="t('config.saving')" class="size-6" />
        <span v-else>{{ t("config.delete.confirm") }}</span>
      </M3Button>
    </template>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import { productionPhrase, settingEffects, type SettingChannel } from "@capuchoo/core";
import type { AppSetting } from "@/domains/appSettings/appSettings.mappers";
import { useSettingWrites } from "../../composables/config/useSettingWrites";
import EffectList from "./EffectList.vue";
import PhraseField from "@/shared/components/confirm/PhraseField.vue";
import RefusalNote from "@/shared/components/confirm/RefusalNote.vue";

/** Deleting a setting with every value it has: phones go back to the value built into the app. */
const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{ setting: AppSetting; channels: readonly SettingChannel[] }>();
const emit = defineEmits<{ deleted: [] }>();
const { t } = useI18n();
const snackbar = useSnackbar();
const writes = useSettingWrites();
const typed = ref("");

const effects = computed(() => settingEffects(props.channels, props.setting, null));
const phrase = computed(() => {
  const refused = writes.refusal.value;
  return refused?.kind === "confirm" ? refused.phrase : productionPhrase(effects.value);
});

watch(open, (value) => {
  if (!value) return;
  typed.value = "";
  writes.forget();
});

async function remove() {
  const { key } = props.setting;
  if (!(await writes.remove(props.setting, phrase.value))) return;
  open.value = false;
  void snackbar.show({ message: t("config.delete.done", { key }) });
  emit("deleted");
}
</script>

<style scoped>
.delete-setting:not(:disabled) {
  background: var(--md-sys-color-error);
  color: var(--md-sys-color-on-error);
}
</style>
