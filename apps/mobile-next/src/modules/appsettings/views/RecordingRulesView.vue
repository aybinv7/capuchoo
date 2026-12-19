<template>
  <AppPage :title="t('recording.title')" :subtitle="app?.name" name="app-recording" back>
    <BrandPullToRefresh :refresh="rules.refresh" :label="t('recording.refresh')" />
    <div class="flex flex-col gap-6 px-4 pb-32">
      <M3LinearProgress v-if="rules.loading.value" :wavy="false" :label="t('recording.loading')" />
      <p v-else-if="rules.error.value" class="type-body-small m-0 px-2 text-rec" role="status">
        {{ rules.error.value }}
      </p>
      <p
        v-if="!rules.canEdit.value"
        class="type-body-medium m-0 flex items-center gap-3 rounded-lg bg-surface-container px-4 py-3 text-on-surface-variant"
        role="note"
      >
        <i-ms-lock-outline-rounded class="size-5 shrink-0" />
        <span>{{ t("recording.readOnly") }}</span>
      </p>

      <section class="flex flex-col gap-3">
        <h2 class="type-title-small-emphasized m-0 px-2 text-primary">
          {{ t("recording.default") }}
        </h2>
        <RecordingModePicker
          :model-value="editor.draft.draft.value.mode"
          :readonly="!editor.editable.value"
          @update:model-value="editor.draft.setMode"
        />
      </section>

      <section class="flex flex-col gap-3" :inert="!editor.editable.value || undefined">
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
            :selected="editor.draft.draft.value.triggers.includes(trigger)"
            @update:selected="editor.draft.toggleTrigger(trigger, $event)"
          />
        </div>
      </section>

      <M3List variant="segmented" :inert="!editor.editable.value || undefined">
        <M3ListItem
          :headline="t('recording.wifiOnly')"
          :supporting="t('recording.wifiOnlyAbout')"
          multiline
        >
          <template #leading><i-ms-wifi-rounded /></template>
          <template #trailing>
            <M3Switch
              :model-value="editor.draft.draft.value.wifiOnly"
              :label="t('recording.wifiOnly')"
              @update:model-value="editor.draft.setWifiOnly"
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
            @remove="editor.remove(rule, $event)"
            @end-live="editor.endLive(rule, $event)"
          />
        </M3List>
        <p v-else class="type-body-medium m-0 px-2 text-on-surface-variant">
          {{ t("recording.noOverrides") }}
        </p>
      </section>
    </div>

    <template #fab>
      <RecordingSaveBar
        :count="editor.draft.changes.value.length"
        :busy="rules.busy.value"
        @save="editor.save"
        @discard="editor.discard"
      />
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import type { Router } from "framework7/types";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import RecordingModePicker from "../components/RecordingModePicker.vue";
import RecordingOverrideRow from "../components/RecordingOverrideRow.vue";
import RecordingSaveBar from "../components/RecordingSaveBar.vue";
import { useRecordingEditor } from "../composables/useRecordingEditor";

const TRIGGERS = ["error", "shake", "manual", "app"] as const;

const props = defineProps<{ f7router: Router.Router }>();
const { t } = useI18n();
const { app } = useWorkspace();
const editor = useRecordingEditor({ leave: () => props.f7router.back() });
const rules = editor.rules;
const now = useNow({ interval: 30_000 });
</script>
