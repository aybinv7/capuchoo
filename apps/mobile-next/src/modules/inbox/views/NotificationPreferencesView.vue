<template>
  <AppPage :title="t('inbox.preferences.title')" name="inbox-preferences" back>
    <p class="type-body-medium m-0 px-6 pt-2 pb-3 text-on-surface-variant">
      {{ t("inbox.preferences.explain") }}
    </p>
    <PushBanner :permission="push" @enable="pushControl.enable" />

    <DetailSkeleton
      v-if="prefs.loading.value && !prefs.preferences.value"
      :label="t('inbox.loading')"
    />
    <EmptyState
      v-else-if="prefs.error.value"
      shape="square"
      :headline="t('inbox.preferences.failed')"
      :text="prefs.error.value"
    >
      <template #icon><i-ms-cloud-off-outline-rounded class="size-10" /></template>
      <M3Button variant="tonal" @click="prefs.reload">{{ t("inbox.retry") }}</M3Button>
    </EmptyState>
    <template v-else-if="prefs.preferences.value">
      <M3List variant="segmented" inset>
        <M3ListItem
          v-for="row in prefs.preferences.value.kinds"
          :key="row.kind"
          multiline
          :headline="t(`inbox.preferences.kinds.${row.kind}.title`)"
          :supporting="
            t(`inbox.preferences.kinds.${row.kind}.text`, { role: t(`roles.${row.min_role}`) })
          "
        >
          <template #trailing>
            <M3Switch
              :model-value="row.push"
              :label="t(`inbox.preferences.kinds.${row.kind}.title`)"
              @update:model-value="(value: boolean) => prefs.set(row.kind, value)"
            />
          </template>
        </M3ListItem>
      </M3List>
      <p
        v-if="!prefs.preferences.value.push_available"
        class="type-body-small m-0 px-6 pt-3 text-on-surface-variant"
      >
        {{ t("inbox.preferences.serverOff") }}
      </p>
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import DetailSkeleton from "@/shared/components/skeleton/DetailSkeleton.vue";
import { pushControl } from "@/shared/push/pushControl";
import PushBanner from "../components/PushBanner.vue";
import { usePushPreferences } from "../composables/usePushPreferences";

const { t } = useI18n();
const prefs = usePushPreferences();
const push = pushControl.permission;
</script>
