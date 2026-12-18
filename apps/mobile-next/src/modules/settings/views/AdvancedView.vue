<template>
  <AppPage :title="t('settings.advanced.title')" name="settings-advanced" back>
    <SectionHeader :title="t('settings.role.title')" />
    <p class="type-body-medium m-0 px-6 pb-3 text-on-surface-variant">
      {{ t("settings.role.explain") }}
    </p>
    <M3List variant="segmented" inset>
      <M3ListItem
        clickable
        :selected="roles.override.value === null"
        :headline="t('settings.role.server')"
        :supporting="serverSupporting"
        @click="roles.choose(null)"
      >
        <template #leading><i-ms-shield-person-outline-rounded /></template>
        <template v-if="roles.override.value === null" #trailing>
          <i-ms-check-rounded class="text-primary" />
        </template>
      </M3ListItem>
      <M3ListItem
        v-for="option in roles.options"
        :key="option.role"
        clickable
        multiline
        :selected="roles.override.value === option.role"
        :headline="t(`roles.${option.role}`)"
        :supporting="t(`settings.role.describe.${option.role}`)"
        @click="roles.choose(option.role)"
      >
        <template #leading><component :is="option.icon" /></template>
        <template v-if="roles.override.value === option.role" #trailing>
          <i-ms-check-rounded class="text-primary" />
        </template>
      </M3ListItem>
    </M3List>

    <SectionHeader :title="t('settings.storage.title')" />
    <M3List variant="segmented" inset>
      <M3ListItem :headline="t('settings.storage.engine')" :supporting="storage">
        <template #leading><i-ms-database-outline-rounded /></template>
      </M3ListItem>
      <M3ListItem
        v-if="!durable"
        :headline="t('settings.storage.notDurable')"
        :supporting="tradeoff"
        multiline
        tone="destructive"
      >
        <template #leading><i-ms-info-outline-rounded /></template>
      </M3ListItem>
    </M3List>
  </AppPage>
</template>

<script setup lang="ts">
import { activeStorage, activeStorageLabel } from "@/shared/database/database";
import { useRoleSwitch } from "../composables/useRoleSwitch";

const { t } = useI18n();
const roles = useRoleSwitch();

const serverSupporting = computed(() =>
  roles.serverRole.value
    ? t("settings.role.serverIs", { role: t(`roles.${roles.serverRole.value}`) })
    : t("settings.role.serverUnknown"),
);

const storage = activeStorageLabel();
const durable = activeStorage().durable;
const tradeoff = activeStorage().tradeoff;
</script>
