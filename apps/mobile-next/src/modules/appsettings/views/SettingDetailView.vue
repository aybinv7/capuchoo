<template>
  <AppPage :title="settingKey" :subtitle="app?.name" name="app-setting" back :heading="false">
    <template v-if="setting && config.canDefine.value" #actions>
      <M3IconButton :label="t('config.edit.title')" @click="edit">
        <i-ms-edit-outline-rounded />
      </M3IconButton>
      <M3IconButton :label="t('config.delete.confirm')" @click="deleting = true">
        <i-ms-delete-outline-rounded />
      </M3IconButton>
    </template>
    <BrandPullToRefresh :refresh="refresh" :label="t('config.refresh')" />

    <div v-if="setting" class="flex flex-col gap-5 px-4 pt-2 pb-10">
      <header class="flex flex-col gap-3" data-page-title>
        <div class="flex items-center gap-4">
          <M3Shape
            shape="cookie6Sided"
            class="size-16 shrink-0 bg-secondary-container text-on-secondary-container"
          >
            <component :is="KIND_ICONS[setting.kind]" class="size-8" />
          </M3Shape>
          <div class="flex min-w-0 flex-col gap-1">
            <h1 class="mono type-headline-small m-0 break-all text-on-surface" dir="ltr">
              {{ setting.key }}
            </h1>
            <span class="type-label-large text-on-surface-variant">{{ shape }}</span>
          </div>
        </div>
        <p v-if="setting.description" class="type-body-large m-0 px-2 text-on-surface" dir="auto">
          {{ setting.description }}
        </p>
      </header>
      <p v-if="config.error.value" class="type-body-small m-0 px-2 text-rec" role="status">
        {{ config.error.value }}
      </p>

      <section class="flex flex-col gap-2">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">{{ t("config.served") }}</h2>
        <M3List variant="segmented" :label="t('config.served')">
          <ServedRow
            :channel="null"
            :value="setting.default"
            own
            :locked="config.blockOf(setting, null) !== null"
            @change="change(null)"
          />
          <ServedRow
            v-for="channel in config.channels.value"
            :key="channel.name"
            :channel="channel"
            :value="servedSetting(setting, channel.name)"
            :own="ownValue(setting, channel.name) !== null"
            :locked="config.blockOf(setting, channel.name) !== null"
            @change="change(channel.name)"
          />
        </M3List>
      </section>

      <section class="flex flex-col gap-2">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">
          {{ t("config.history.title") }}
        </h2>
        <p v-if="history.error.value" class="type-body-small m-0 px-2 text-rec" role="status">
          {{ history.error.value }}
        </p>
        <M3Timeline v-if="history.changes.value.length > 0" :label="t('config.history.title')">
          <SettingHistoryRow
            v-for="(entry, index) in history.changes.value"
            :key="entry.id"
            :change="entry"
            :latest="index === 0"
          />
        </M3Timeline>
        <ListSkeleton
          v-else-if="history.loading.value || !history.loaded.value"
          :label="t('config.history.loading')"
          :rows="3"
        />
        <p
          v-else-if="!history.error.value"
          class="type-body-medium m-0 px-2 text-on-surface-variant"
        >
          {{ t("config.history.none") }}
        </p>
      </section>
    </div>
    <DetailSkeleton
      v-else-if="!config.loaded.value || config.loading.value"
      :label="t('config.loading')"
      :tiles="0"
      :rows="4"
    />
    <EmptyState
      v-else
      shape="cookie6Sided"
      :headline="t('config.gone.headline')"
      :text="config.error.value ?? t('config.gone.text')"
    >
      <template #icon><i-ms-search-off-rounded class="size-10" /></template>
    </EmptyState>

    <ValueSheet
      v-model:target="target"
      :settings="config.settings.value"
      :channels="config.channels.value"
    />
    <DeleteSettingSheet
      v-if="setting"
      v-model:open="deleting"
      :setting="setting"
      :channels="config.channels.value"
      @deleted="props.f7router.back()"
    />
  </AppPage>
</template>

<script setup lang="ts">
import { servedSetting } from "@capuchoo/core";
import type { Router } from "framework7/types";
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import EmptyState from "@/shared/components/layout/EmptyState.vue";
import DetailSkeleton from "@/shared/components/skeleton/DetailSkeleton.vue";
import ListSkeleton from "@/shared/components/skeleton/ListSkeleton.vue";
import DeleteSettingSheet from "../components/config/DeleteSettingSheet.vue";
import { KIND_ICONS } from "../components/config/kindIcons";
import ServedRow from "../components/config/ServedRow.vue";
import SettingHistoryRow from "../components/config/SettingHistoryRow.vue";
import ValueSheet from "../components/config/ValueSheet.vue";
import { useRemoteConfig } from "../composables/config/useRemoteConfig";
import { useSettingHistory } from "../composables/config/useSettingHistory";
import type { ValueTarget } from "../composables/config/useValueEditor";
import { shapeWords } from "../utils/config/shapeWords";
import { ownValue } from "../utils/config/valueChange";

/** One setting: what every channel is served, each one tap from being changed, and who changed it. */
const props = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t } = useI18n();
const snackbar = useSnackbar();
const settingKey = props.f7route.params.settingKey ?? "";
const config = useRemoteConfig();
const history = useSettingHistory(settingKey);
const app = config.app;
const setting = computed(() => config.find(settingKey));
const target = shallowRef<ValueTarget | null>(null);
const deleting = ref(false);

const shape = computed(() => {
  if (!setting.value) return "";
  const words = shapeWords(setting.value);
  return t(words.key, words.params ?? {});
});

function change(channel: string | null) {
  if (!setting.value) return;
  const block = config.blockOf(setting.value, channel);
  if (block) void snackbar.show({ message: t(`config.blocked.${block}`) });
  else target.value = { key: settingKey, channel };
}

function edit() {
  props.f7router.navigate(`/app-settings/config/${settingKey}/edit/`);
}

async function refresh() {
  await Promise.all([config.refresh(), history.refresh()]);
}
</script>
