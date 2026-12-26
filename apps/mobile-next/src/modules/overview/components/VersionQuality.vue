<template>
  <M3List variant="segmented" inset :label="t('overview.versions.label')">
    <M3ListItem
      v-for="row in props.versions"
      :key="row.version"
      clickable
      :headline="row.version"
      :supporting="supporting(row)"
      @click="emit('open', row.version)"
    >
      <template #leading>
        <span class="mono type-label-large text-on-surface-variant" dir="ltr">v</span>
      </template>
      <template #trailing>
        <span class="flex w-24 flex-col items-end gap-1">
          <span
            class="mono type-label-medium"
            :class="rate(row) >= WARN ? 'text-rec' : 'text-on-surface-variant'"
            dir="ltr"
          >
            {{ formatPercent(row.sessions > 0 ? rate(row) : null, locale) }}
          </span>
          <M3LinearProgress
            class="w-full"
            :value="rate(row)"
            :wavy="false"
            :label="t('overview.versions.rate', { version: row.version })"
          />
        </span>
      </template>
    </M3ListItem>
  </M3List>
</template>

<script setup lang="ts">
import { formatCount, formatPercent } from "@/shared/utils/format/format";
import type { VersionCount } from "../composables/useOverview";

const WARN = 0.05;

/**
 * Each recent version with the share of its sessions that hit an error: which release hurts. A row
 * opens that version's sessions.
 */
const props = defineProps<{ versions: readonly VersionCount[] }>();
const emit = defineEmits<{ open: [version: string] }>();
const { t, locale } = useI18n();

function rate(row: VersionCount): number {
  return row.sessions > 0 ? Math.min(1, row.error_sessions / row.sessions) : 0;
}

function supporting(row: VersionCount): string {
  return t("overview.versions.supporting", {
    sessions: formatCount(row.sessions, locale.value),
    devices: formatCount(row.devices, locale.value),
  });
}
</script>
