<template>
  <AppPage :title="t('settings.title')" name="settings" back>
    <SectionHeader :title="t('settings.appearance')" />
    <div class="mx-4 flex flex-col gap-0.5">
      <PalettePicker
        :model-value="appearance.settings.value.palette"
        :label="t('settings.palette.label')"
        :supporting="t('settings.palette.note')"
        :options="appearance.paletteOptions.value"
        @update:model-value="appearance.setPalette"
      />
      <SettingsChoice
        :model-value="appearance.settings.value.mode"
        :label="t('settings.mode.label')"
        :options="appearance.modeOptions.value"
        @update:model-value="appearance.setMode"
      >
        <template #icon><component :is="appearance.modeIcon.value" /></template>
      </SettingsChoice>
      <SettingsChoice
        :model-value="appearance.settings.value.contrast"
        :label="t('settings.contrast.label')"
        :options="appearance.contrastOptions.value"
        @update:model-value="appearance.setContrast"
      >
        <template #icon><i-ms-contrast-rounded /></template>
      </SettingsChoice>
      <SettingsChoice
        :model-value="appearance.settings.value.motion"
        :label="t('settings.motion.label')"
        :supporting="t('settings.motion.note')"
        :options="appearance.motionOptions.value"
        @update:model-value="appearance.setMotion"
      >
        <template #icon><i-ms-animation-rounded /></template>
      </SettingsChoice>
    </div>

    <SectionHeader :title="t('settings.general')" />
    <M3List variant="segmented" inset>
      <M3ListItem
        clickable
        :headline="t('settings.language')"
        :supporting="language.current.value"
        @click="language.choose"
      >
        <template #leading><i-ms-language-rounded /></template>
      </M3ListItem>
      <M3ListItem
        clickable
        :headline="t('settings.notifications.title')"
        :supporting="t('settings.notifications.summary')"
        @click="f7router.navigate('/inbox/preferences/')"
      >
        <template #leading><i-ms-notifications-outline-rounded /></template>
        <template #trailing><i-ms-chevron-right-rounded class="rtl:-scale-x-100" /></template>
      </M3ListItem>
      <M3ListItem
        clickable
        :headline="t('settings.advanced.title')"
        :supporting="t('settings.advanced.summary')"
        @click="f7router.navigate('/settings/advanced/')"
      >
        <template #leading><i-ms-tune-rounded /></template>
        <template #trailing><i-ms-chevron-right-rounded class="rtl:-scale-x-100" /></template>
      </M3ListItem>
    </M3List>

    <SectionHeader :title="t('settings.about.title')" />
    <M3List variant="segmented" inset>
      <M3ListItem :headline="t('settings.about.version')">
        <template #leading><i-ms-verified-outline-rounded /></template>
        <template #trailing><span class="mono type-body-medium">{{ version }}</span></template>
      </M3ListItem>
      <M3ListItem :headline="t('settings.about.platform')" :trailing-text="platform">
        <template #leading><i-ms-phone-android-outline-rounded /></template>
      </M3ListItem>
    </M3List>
  </AppPage>
</template>

<script setup lang="ts">
import { Capacitor } from "@capacitor/core";
import type { Router } from "framework7/types";
import PalettePicker from "../components/PalettePicker.vue";
import SettingsChoice from "../components/SettingsChoice.vue";
import { useAppearance } from "../composables/useAppearance";
import { useLanguagePicker } from "../composables/useLanguagePicker";

defineProps<{ f7router: Router.Router }>();

const { t } = useI18n();
const appearance = useAppearance();
const language = useLanguagePicker();
const version = __APP_VERSION__;
const platform = Capacitor.getPlatform();
</script>
