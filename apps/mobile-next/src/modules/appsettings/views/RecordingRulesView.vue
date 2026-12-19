<template>
  <AppPage :title="t('recording.title')" :subtitle="app?.name" name="app-recording" back>
    <M3PullToRefresh :refresh="rules.refresh" :label="t('recording.refresh')" />
    <div class="flex flex-col gap-6 px-4 pb-10">
      <M3LinearProgress v-if="rules.loading.value" :label="t('recording.loading')" />
      <p v-else-if="rules.error.value" class="type-body-small m-0 px-2 text-rec" role="status">
        {{ rules.error.value }}
      </p>
      <p v-if="!rules.canEdit.value" class="type-body-small m-0 px-2 text-on-surface-variant">
        {{ t("recording.readOnly") }}
      </p>

      <section class="flex flex-col gap-3">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">
          {{ t("recording.default") }}
        </h2>
        <RecordingModePicker
          :model-value="rules.layer.value.mode"
          :disabled="!rules.canEdit.value || rules.busy.value"
          @update:model-value="rules.setMode"
        />
      </section>

      <section class="flex flex-col gap-3">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">
          {{ t("recording.triggers.title") }}
        </h2>
        <p class="type-body-medium m-0 px-2 text-on-surface-variant">
          {{ t("recording.triggers.about") }}
        </p>
        <div class="flex flex-wrap gap-2">
          <M3Chip
            v-for="trigger in TRIGGERS"
            :key="trigger"
            kind="filter"
            :label="t(`recording.triggers.${trigger}`)"
            :disabled="!rules.canEdit.value || rules.busy.value"
            :selected="rules.layer.value.triggers.includes(trigger)"
            @update:selected="rules.toggleTrigger(trigger, $event)"
          />
        </div>
      </section>

      <M3List variant="segmented">
        <M3ListItem
          :headline="t('recording.wifiOnly')"
          :supporting="t('recording.wifiOnlyAbout')"
          multiline
        >
          <template #leading><i-ms-wifi-rounded /></template>
          <template #trailing>
            <M3Switch
              :model-value="rules.layer.value.wifiOnly"
              :label="t('recording.wifiOnly')"
              :disabled="!rules.canEdit.value || rules.busy.value"
              @update:model-value="rules.setWifiOnly"
            />
          </template>
        </M3ListItem>
      </M3List>

      <section class="flex flex-col gap-2">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">
          {{ t("recording.overrides") }}
        </h2>
        <M3List
          v-if="rules.overrides.value.length > 0"
          variant="segmented"
          :label="t('recording.overrides')"
        >
          <RecordingOverrideRow
            v-for="rule in rules.overrides.value"
            :key="rule.id"
            :rule="rule"
            :editable="rules.canEdit.value"
            :busy="rules.busy.value"
            :now="now.getTime()"
            @remove="rules.remove(rule)"
            @end-live="rules.endLive(rule)"
          />
        </M3List>
        <p v-else class="type-body-medium m-0 px-2 text-on-surface-variant">
          {{ t("recording.noOverrides") }}
        </p>
      </section>
    </div>
  </AppPage>
</template>

<script setup lang="ts">
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import RecordingModePicker from "../components/RecordingModePicker.vue";
import RecordingOverrideRow from "../components/RecordingOverrideRow.vue";
import { useRecordingRules } from "../composables/useRecordingRules";

const TRIGGERS = ["error", "shake", "manual", "app"] as const;

const { t } = useI18n();
const { app } = useWorkspace();
const rules = useRecordingRules();
const now = useNow({ interval: 30_000 });
</script>
