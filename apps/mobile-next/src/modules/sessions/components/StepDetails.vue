<template>
  <FactList :facts="facts" />
</template>

<script setup lang="ts">
import type { StepLaneEntry } from "@capuchoo/replay";
import { bestLocator } from "../utils/activityText";
import FactList, { type Fact } from "@/shared/components/layout/FactList.vue";

/** What the person did and every way a test could find that element again. */
const props = defineProps<{ entry: StepLaneEntry }>();
const { t } = useI18n();

const facts = computed(() => {
  const { step } = props.entry;
  const target = step.target;
  const locator = bestLocator(target);
  const list: Fact[] = [
    {
      key: "action",
      title: t("replay.step.action"),
      value: t(`replay.step.actions.${step.action}`),
    },
    { key: "locator", title: t("replay.step.locator"), value: locator, mono: true },
  ];
  if (target.name) list.push({ key: "name", title: t("replay.step.name"), value: target.name });
  if (target.role) list.push({ key: "role", title: t("replay.step.role"), value: target.role });
  if (step.masked)
    list.push({ key: "value", title: t("replay.step.value"), value: t("replay.step.masked") });
  else if (step.value != null)
    list.push({ key: "value", title: t("replay.step.value"), value: step.value, mono: true });
  if (step.key) list.push({ key: "key", title: t("replay.step.key"), value: step.key, mono: true });
  if (target.css !== locator)
    list.push({ key: "css", title: t("replay.step.css"), value: target.css, mono: true });
  return list;
});
</script>
