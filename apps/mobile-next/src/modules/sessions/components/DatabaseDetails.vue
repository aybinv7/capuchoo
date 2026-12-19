<template>
  <div class="flex flex-col gap-4">
    <FactList :facts="facts" />
    <p v-if="props.entry.error" class="type-body-medium m-0 text-rec" role="alert">
      {{ props.entry.error }}
    </p>
    <ol
      v-if="shown.length > 0"
      class="m-0 flex list-none flex-col divide-y divide-outline-variant overflow-hidden rounded-xl bg-surface-container p-0"
      dir="ltr"
    >
      <li v-for="(change, index) in shown" :key="index" class="flex flex-col gap-1 px-4 py-3">
        <span class="flex items-center gap-2">
          <span class="mono type-label-medium rounded-full px-2 py-0.5" :class="OP_TONE[change.op]">
            {{ change.op }}
          </span>
          <span class="mono type-label-large break-all text-on-surface">{{ change.table }}</span>
        </span>
        <span
          v-if="change.op !== 'insert'"
          class="mono type-body-small break-all text-on-surface-variant line-through"
        >
          {{ values(change.old) }}
        </span>
        <span v-if="change.op !== 'delete'" class="mono type-body-small break-all text-on-surface">
          {{ values(change.new) }}
        </span>
      </li>
    </ol>
    <span v-if="hidden > 0" class="type-label-medium self-center text-on-surface-variant">
      {{ t("replay.data.more", { count: hidden }, hidden) }}
    </span>
  </div>
</template>

<script setup lang="ts">
import type { ChangeOp, ChangeValue, DatabaseLaneEntry } from "@capuchoo/replay";
import { changeValue } from "../utils/activityText";
import FactList, { type Fact } from "@/shared/components/layout/FactList.vue";

const SHOWN = 50;

/**
 * A write the app made to one of its databases: where, what kind of report it came from, and each
 * row it touched - the old values struck through above the new. A changeset can carry hundreds of
 * rows; the first fifty are drawn and the rest are counted, the copy action has them all.
 */
const props = defineProps<{ entry: DatabaseLaneEntry }>();
const { t } = useI18n();

const OP_TONE: Record<ChangeOp, string> = {
  insert: "bg-success-container text-on-success-container",
  update: "bg-warning-container text-on-warning-container",
  delete: "bg-rec-container text-on-rec-container",
};

const shown = computed(() => props.entry.changes.slice(0, SHOWN));
const hidden = computed(() => Math.max(0, props.entry.changes.length - SHOWN));

const facts = computed<Fact[]>(() => {
  const entry = props.entry;
  const list: Fact[] = [
    { key: "db", title: t("replay.data.database"), value: entry.db, mono: true },
  ];
  if (entry.table)
    list.push({ key: "table", title: t("replay.data.table"), value: entry.table, mono: true });
  if (entry.type)
    list.push({ key: "type", title: t("replay.data.type"), value: entry.type, mono: true });
  if (entry.rows !== null)
    list.push({ key: "rows", title: t("replay.data.rows"), value: String(entry.rows), mono: true });
  return list;
});

function values(list: readonly ChangeValue[]): string {
  return list
    .filter((value) => value !== undefined)
    .map(changeValue)
    .join(", ");
}
</script>
