<template>
  <div class="flex flex-col gap-3 px-6">
    <div class="flex flex-wrap gap-2">
      <M3Chip kind="assist" :label="t('replay.copy.selector')" @click="copySelector">
        <template #icon><i-ms-ads-click-rounded /></template>
      </M3Chip>
      <M3Chip kind="assist" :label="t('replay.copy.label')" @click="copyLabel">
        <template #icon><i-ms-content-copy-outline-rounded /></template>
      </M3Chip>
    </div>

    <M3List variant="segmented">
      <M3ListItem
        v-for="fact in facts"
        :key="fact.key"
        :headline="fact.title"
        :supporting="fact.value"
        multiline
      />
    </M3List>
  </div>
</template>

<script setup lang="ts">
import type { StepLaneEntry } from "@capuchoo/replay";
import { useCopy } from "../composables/useCopy";
import { bestLocator } from "../utils/activityText";

/** What the person did and every way a test could find that element again. */
const props = defineProps<{ entry: StepLaneEntry }>();
const { t } = useI18n();
const { copy } = useCopy();

const facts = computed(() => {
  const { step } = props.entry;
  const target = step.target;
  const list: Array<{ key: string; title: string; value: string }> = [
    {
      key: "action",
      title: t("replay.step.action"),
      value: t(`replay.step.actions.${step.action}`),
    },
    { key: "locator", title: t("replay.step.locator"), value: bestLocator(target) },
  ];
  if (target.name) list.push({ key: "name", title: t("replay.step.name"), value: target.name });
  if (target.role) list.push({ key: "role", title: t("replay.step.role"), value: target.role });
  if (step.masked)
    list.push({ key: "value", title: t("replay.step.value"), value: t("replay.step.masked") });
  else if (step.value != null)
    list.push({ key: "value", title: t("replay.step.value"), value: step.value });
  if (step.key) list.push({ key: "key", title: t("replay.step.key"), value: step.key });
  if (target.css !== bestLocator(target))
    list.push({ key: "css", title: t("replay.step.css"), value: target.css });
  return list;
});

function copySelector(): void {
  void copy(bestLocator(props.entry.step.target), t("replay.copy.what.selector"));
}

function copyLabel(): void {
  void copy(props.entry.label, t("replay.copy.what.label"));
}
</script>
