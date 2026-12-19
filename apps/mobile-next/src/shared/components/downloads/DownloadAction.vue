<template>
  <div class="flex flex-col gap-2">
    <div v-if="props.state.kind === 'downloading'" class="flex flex-col gap-1.5">
      <M3LinearProgress
        :value="props.state.ratio ?? undefined"
        :wavy="false"
        :label="t('downloads.progress', { percent })"
      />
      <span class="type-label-medium text-on-surface-variant">{{ progressText }}</span>
    </div>
    <p
      v-else-if="props.state.kind === 'failed'"
      class="type-body-small flex items-start gap-2 rounded-md bg-rec-container px-3 py-2 text-on-rec-container"
      role="alert"
    >
      <i-ms-error-outline-rounded class="mt-0.5 size-4 shrink-0" />
      {{ failure }}
    </p>
    <p
      v-else-if="blocked"
      class="type-body-small flex items-start gap-2 rounded-md bg-warning-container px-3 py-2 text-on-warning-container"
    >
      <i-ms-key-outline-rounded class="mt-0.5 size-4 shrink-0" />
      {{
        props.state.kind === "ready" && props.state.install === "newer"
          ? t("downloads.newerInstalled")
          : t("downloads.conflict")
      }}
    </p>

    <div class="flex gap-2">
      <M3Button
        v-if="props.state.kind === 'none'"
        class="flex-1"
        :disabled="props.busy"
        @click="emit('download')"
      >
        <template #icon><i-ms-download-rounded /></template>
        {{ t("downloads.download", { size: props.size }) }}
      </M3Button>
      <M3Button
        v-else-if="props.state.kind === 'downloading'"
        class="flex-1"
        variant="tonal"
        @click="emit('cancel')"
      >
        <template #icon><i-ms-pause-rounded /></template>
        {{ t("downloads.pause") }}
      </M3Button>
      <M3Button
        v-else-if="props.state.kind === 'paused' || props.state.kind === 'failed'"
        class="flex-1"
        :disabled="props.busy"
        @click="emit('download')"
      >
        <template #icon
          ><i-ms-refresh-rounded v-if="props.state.kind === 'failed'" /><i-ms-play-arrow-rounded
            v-else
        /></template>
        {{ props.state.kind === "failed" ? t("downloads.retry") : t("downloads.resume") }}
      </M3Button>
      <template v-else-if="props.state.kind === 'ready'">
        <M3Button
          v-if="blocked"
          class="flex-1"
          variant="tonal"
          :disabled="props.busy"
          @click="emit('uninstall')"
        >
          <template #icon><i-ms-delete-outline-rounded /></template>
          {{ t("downloads.uninstallFirst") }}
        </M3Button>
        <M3Button
          v-else-if="props.state.install === 'this'"
          class="flex-1"
          variant="tonal"
          @click="emit('open')"
        >
          <template #icon><i-ms-open-in-new-rounded /></template>
          {{ t("downloads.open") }}
        </M3Button>
        <M3Button v-else class="flex-1" :disabled="props.busy" @click="emit('install')">
          <template #icon><i-ms-install-mobile-rounded /></template>
          {{ installLabel }}
        </M3Button>
      </template>
      <M3IconButton
        v-if="props.state.kind !== 'none' && props.state.kind !== 'downloading'"
        :label="t('downloads.delete')"
        variant="outlined"
        @click="emit('remove')"
      >
        <i-ms-delete-outline-rounded />
      </M3IconButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { DownloadState } from "@/shared/downloads/downloadState";
import { formatBytes, formatPercent } from "@/shared/utils/format/format";

/**
 * The one control for a build on this phone. It only ever offers the next step: download, then
 * install from the finished file - never both in one press, so a refused install never costs a
 * second download. A signing conflict is named before the person meets Android's vaguer refusal.
 */
const props = defineProps<{ state: DownloadState; size: string; busy?: boolean }>();
const emit = defineEmits<{
  download: [];
  cancel: [];
  install: [];
  uninstall: [];
  open: [];
  remove: [];
}>();
const { t, locale } = useI18n();

const percent = computed(() =>
  props.state.kind === "downloading" ? formatPercent(props.state.ratio, locale.value) : "",
);
const progressText = computed(() =>
  props.state.kind === "downloading"
    ? t("downloads.progressBytes", {
        bytes: formatBytes(props.state.bytes, locale.value),
        size: props.size,
      })
    : "",
);
const blocked = computed(
  () =>
    props.state.kind === "ready" &&
    (props.state.install === "conflict" || props.state.install === "newer"),
);
const failure = computed(() => {
  if (props.state.kind !== "failed") return "";
  if (props.state.reason === "checksum") return t("downloads.failed.checksum");
  if (props.state.reason === "missing") return t("downloads.failed.missing");
  return props.state.message ?? t("downloads.failed.other");
});
const installLabel = computed(() => {
  if (props.state.kind !== "ready") return "";
  if (props.state.install === "older") return t("downloads.update");
  return t("downloads.install");
});
</script>
