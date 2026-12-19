<template>
  <dl
    class="bevel m-0 flex flex-col divide-y divide-outline-variant rounded-lg bg-surface-container-low"
  >
    <FactRow :label="t('builds.size')" :value="formatBytes(row.size_bytes, locale)" mono />
    <FactRow
      :label="t('builds.uploaded')"
      :value="formatDateTime(row.created_at, locale)"
      :hint="row.uploaded_by ?? undefined"
    />
    <FactRow
      v-if="props.artefact.kind === 'native' && props.artefact.row.min_sdk"
      :label="t('builds.minSdk')"
      :value="t('builds.sdkLevel', { level: props.artefact.row.min_sdk })"
    />
    <FactRow
      v-if="props.artefact.kind === 'bundle' && props.artefact.row.min_native_version"
      :label="t('builds.minNative')"
      :value="t('builds.code', { code: props.artefact.row.min_native_version })"
      mono
    />
    <FactRow
      :label="t('builds.signature')"
      :value="row.signed ? t('builds.signed') : t('builds.unsigned')"
      :tone="row.signed ? 'success' : 'warning'"
    >
      <template #icon>
        <i-ms-verified-outline-rounded v-if="row.signed" class="size-4 shrink-0" />
        <i-ms-gpp-maybe-outline-rounded v-else class="size-4 shrink-0" />
      </template>
    </FactRow>
    <FactRow
      v-for="hash in hashes"
      :key="hash.label"
      :label="hash.label"
      :value="shorten(hash.value)"
      mono
    >
      <template #action>
        <M3IconButton
          :label="t('builds.copy', { what: hash.label })"
          @click="emit('copy', hash.value, hash.label)"
        >
          <i-ms-content-copy-outline-rounded />
        </M3IconButton>
      </template>
    </FactRow>
  </dl>
</template>

<script setup lang="ts">
import { formatBytes, formatDateTime } from "@/shared/utils/format/format";
import type { Artefact } from "../composables/useDelivery";
import FactRow from "./FactRow.vue";

/**
 * Everything else worth knowing about a build, as one sheet of label and value: a dozen equal
 * tiles made "14 MB" as loud as "Unsigned". Hashes are shortened to what a person compares - the
 * first and last characters - and copied whole.
 */
const props = defineProps<{ artefact: Artefact }>();
const emit = defineEmits<{ copy: [value: string, label: string] }>();
const { t, locale } = useI18n();

const row = computed(() => props.artefact.row);

const hashes = computed(() => {
  const list: { label: string; value: string }[] = [];
  if (row.value.sha256) list.push({ label: "SHA-256", value: row.value.sha256 });
  if (props.artefact.kind === "native" && props.artefact.row.signing_cert_sha256)
    list.push({ label: t("builds.certificate"), value: props.artefact.row.signing_cert_sha256 });
  return list;
});

function shorten(hash: string): string {
  return hash.length > 20 ? `${hash.slice(0, 8)}…${hash.slice(-8)}` : hash;
}
</script>
