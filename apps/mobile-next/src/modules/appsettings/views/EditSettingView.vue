<template>
  <AppPage :title="t('config.edit.title')" :subtitle="settingKey" name="app-edit-setting" back>
    <form v-if="setting" class="flex flex-col gap-6 px-4 pb-10" novalidate @submit.prevent="save">
      <p class="type-body-medium m-0 px-2 text-on-surface-variant">{{ t("config.edit.about") }}</p>
      <DefinitionFields
        v-model="form.draft.value"
        fixed
        :shape-problem="form.problem.value"
        :inert="form.busy.value || undefined"
      />
      <RefusalNote v-if="misfit" :message="misfit" />
      <RefusalNote v-else-if="form.message.value" :message="form.message.value" />
      <M3Button type="submit" size="m" class="w-full" :disabled="!form.ready.value">
        <M3LoadingIndicator v-if="form.busy.value" :label="t('config.saving')" class="size-6" />
        <span v-else>{{ t("config.edit.save") }}</span>
      </M3Button>
    </form>
    <DetailSkeleton
      v-else-if="!config.loaded.value || config.loading.value"
      :label="t('config.loading')"
      :tiles="0"
      :rows="3"
    />
    <EmptyState
      v-else
      shape="cookie6Sided"
      :headline="t('config.gone.headline')"
      :text="t('config.gone.text')"
    >
      <template #icon><i-ms-search-off-rounded class="size-10" /></template>
    </EmptyState>
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import EmptyState from "@/shared/components/layout/EmptyState.vue";
import DetailSkeleton from "@/shared/components/skeleton/DetailSkeleton.vue";
import DefinitionFields from "../components/config/DefinitionFields.vue";
import RefusalNote from "@/shared/components/confirm/RefusalNote.vue";
import { useRemoteConfig } from "../composables/config/useRemoteConfig";
import { useSettingEdit } from "../composables/config/useSettingEdit";
import { useSettingPage } from "../composables/config/useSettingPage";

/** Editing what a setting is: its limits, its choices, its description. No value changes here. */
const props = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t } = useI18n();
const settingKey = props.f7route.params.settingKey ?? "";
const config = useRemoteConfig();
const setting = computed(() => config.find(settingKey));
const form = useSettingEdit(() => setting.value);
const page = useSettingPage({
  dirty: () => form.dirty.value,
  save: form.save,
  leave: () => props.f7router.back(),
});
const misfit = computed(() => {
  const found = form.misfit.value;
  if (!found) return null;
  const value = found.value === "" ? t("config.value.empty") : String(found.value);
  return found.channel === null
    ? t("config.edit.misfitDefault", { value })
    : t("config.edit.misfit", { channel: found.channel, value });
});

function save() {
  if (form.ready.value) void page.submit(t("config.saved", { key: settingKey }));
}
</script>
