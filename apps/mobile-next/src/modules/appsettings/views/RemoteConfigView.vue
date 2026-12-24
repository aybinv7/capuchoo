<template>
  <AppPage :title="t('config.title')" :subtitle="app?.name" name="app-config" back>
    <BrandPullToRefresh :refresh="config.refresh" :label="t('config.refresh')" />
    <div class="flex flex-col gap-4 pb-32">
      <p v-if="config.error.value" class="type-body-small m-0 px-6 text-rec" role="status">
        {{ config.error.value }}
      </p>
      <p
        v-if="!config.canChange.value"
        class="type-body-medium mx-4 my-0 flex items-start gap-3 rounded-lg bg-surface-container px-4 py-3 text-on-surface-variant"
        role="note"
      >
        <i-ms-lock-outline-rounded class="mt-0.5 size-5 shrink-0" />
        <span>{{ t("config.readOnly") }}</span>
      </p>
      <M3List
        v-if="config.settings.value.length > 0"
        variant="segmented"
        inset
        :label="t('config.title')"
      >
        <SettingRow
          v-for="setting in config.settings.value"
          :key="setting.key"
          :setting="setting"
          :channels="config.channels.value"
          :locked="config.blockOf(setting, null) !== null"
          @open="props.f7router.navigate(`/app-settings/config/${setting.key}/`)"
          @change="target = { key: setting.key, channel: null, start: $event }"
        />
      </M3List>
      <ListSkeleton
        v-else-if="!config.loaded.value || config.loading.value"
        :label="t('config.loading')"
        :rows="5"
        leading="rounded"
      />
      <EmptyState
        v-else-if="!config.error.value"
        shape="cookie6Sided"
        :headline="t('config.empty.headline')"
        :text="t(config.canDefine.value ? 'config.empty.text' : 'config.empty.askAdmin')"
      >
        <template #icon><i-ms-instant-mix-outline-rounded class="size-10" /></template>
      </EmptyState>
      <p
        v-if="config.untyped.value > 0"
        class="type-body-small m-0 px-6 text-on-surface-variant"
        role="note"
      >
        {{ t("config.untyped", { count: config.untyped.value }, config.untyped.value) }}
      </p>
    </div>

    <template v-if="config.canDefine.value" #fab="{ extended }">
      <M3Fab
        :label="t('config.add')"
        :extended="extended"
        @click="props.f7router.navigate('/app-settings/new-setting/')"
      >
        <i-ms-add-rounded />
      </M3Fab>
    </template>

    <ValueSheet
      v-model:target="target"
      :settings="config.settings.value"
      :channels="config.channels.value"
    />
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import EmptyState from "@/shared/components/layout/EmptyState.vue";
import ListSkeleton from "@/shared/components/skeleton/ListSkeleton.vue";
import SettingRow from "../components/config/SettingRow.vue";
import ValueSheet from "../components/config/ValueSheet.vue";
import { useRemoteConfig } from "../composables/config/useRemoteConfig";
import type { ValueTarget } from "../composables/config/useValueEditor";

/** Every setting the app reads while it runs, with its value one tap away from being changed. */
const props = defineProps<{ f7router: Router.Router }>();
const { t } = useI18n();
const config = useRemoteConfig();
const app = config.app;
const target = shallowRef<ValueTarget | null>(null);
</script>
