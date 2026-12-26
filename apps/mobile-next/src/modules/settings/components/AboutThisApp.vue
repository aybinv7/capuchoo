<template>
  <M3List variant="segmented" inset :label="t('settings.about.title')">
    <M3ListItem
      v-if="row.status.value.supported"
      clickable
      multiline
      :disabled="row.busy.value"
      :headline="row.headline.value"
      :supporting="row.supporting.value"
      @click="row.act"
    >
      <template #leading>
        <M3LoadingIndicator v-if="row.busy.value" class="size-6" :label="row.supporting.value" />
        <i-ms-cloud-off-outline-rounded
          v-else-if="row.state.value === 'problem'"
          class="text-rec"
        />
        <i-ms-system-update-alt-rounded
          v-else-if="row.state.value === 'offer'"
          class="text-select"
        />
        <i-ms-update-rounded v-else />
      </template>
      <template v-if="row.waiting.value" #trailing>
        <span class="type-label-large text-primary">
          {{
            t(row.waiting.value.kind === "native" ? "selfUpdate.openBuilds" : "selfUpdate.restart")
          }}
        </span>
      </template>
    </M3ListItem>
    <M3ListItem v-if="row.status.value.channel" :headline="t('settings.about.channel')">
      <template #leading><i-ms-alt-route-rounded /></template>
      <template #trailing>
        <span class="mono type-body-medium" dir="ltr">{{ row.status.value.channel }}</span>
      </template>
    </M3ListItem>
    <M3ListItem :headline="t('settings.about.version')">
      <template #leading><i-ms-verified-outline-rounded /></template>
      <template #trailing>
        <span class="mono type-body-medium" dir="ltr">{{ row.status.value.version }}</span>
      </template>
    </M3ListItem>
    <M3ListItem v-if="build" :headline="t('settings.about.build')">
      <template #leading><i-ms-android-rounded /></template>
      <template #trailing>
        <span class="mono type-body-medium" dir="ltr">{{ build }}</span>
      </template>
    </M3ListItem>
    <M3ListItem :headline="t('settings.about.platform')" :trailing-text="platform">
      <template #leading><i-ms-phone-android-outline-rounded /></template>
    </M3ListItem>
  </M3List>
</template>

<script setup lang="ts">
import { Capacitor } from "@capacitor/core";
import { useUpdateRow } from "../composables/useUpdateRow";

/**
 * What this phone runs of Capuchoo and where its updates come from: a check by hand first, then
 * the channel, the version running and the installed build under it, which differ once a web
 * bundle was applied. A build with no update server shows only its version.
 */
const { t } = useI18n();
const row = useUpdateRow();
const platform = Capacitor.getPlatform();
const build = computed(() => {
  const installed = row.status.value.native;
  return installed ? `${installed.version} (${installed.code})` : null;
});
</script>
