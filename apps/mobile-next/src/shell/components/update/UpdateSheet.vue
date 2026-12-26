<template>
  <M3BottomSheet
    :open="sheet.open.value"
    :label="t('selfUpdate.sheet.title')"
    @update:open="!$event && sheet.close()"
  >
    <template #header>
      <div class="flex min-h-14 items-center gap-4">
        <span
          class="bevel flex size-14 shrink-0 items-center justify-center rounded-lg bg-surface-container-highest text-on-surface"
        >
          <BrandMark class="size-10" :progress="drawn" animated />
        </span>
        <div class="flex min-w-0 flex-1 flex-col">
          <h2 class="type-title-large m-0 truncate text-on-surface">
            Capuchoo
            <span v-if="offer" class="mono" dir="ltr">{{ offer.version }}</span>
          </h2>
          <span class="type-body-small truncate text-on-surface-variant">{{ about }}</span>
        </div>
      </div>
    </template>

    <div class="flex flex-col gap-5 px-6">
      <p v-if="!offer" class="type-body-medium m-0 text-on-surface-variant" role="status">
        {{ idle }}
      </p>

      <UpdateProgress
        v-if="step === 'working' || step === 'paused'"
        :ratio="sheet.ratio.value"
        :bytes="sheet.bytes.value"
        :size="offer?.apk?.bytes ?? 0"
        :paused="step === 'paused'"
      />

      <p
        v-if="problem"
        class="type-body-medium m-0 flex items-start gap-3 rounded-lg bg-rec-container px-4 py-3 text-on-rec-container"
        role="alert"
      >
        <i-ms-error-outline-rounded class="mt-0.5 size-5 shrink-0" />
        {{ problem }}
      </p>

      <section v-if="offer?.notes" class="flex flex-col gap-1">
        <h3 class="type-title-small m-0 text-on-surface">{{ t("selfUpdate.sheet.notes") }}</h3>
        <p
          class="type-body-medium m-0 break-words whitespace-pre-line text-on-surface-variant"
          dir="auto"
        >
          {{ offer.notes }}
        </p>
      </section>

      <p v-if="hint" class="type-body-small m-0 text-on-surface-variant" role="note">{{ hint }}</p>
    </div>

    <template v-if="action" #footer>
      <M3Button
        size="m"
        class="w-full"
        :variant="step === 'working' ? 'tonal' : 'filled'"
        :disabled="action.disabled"
        @click="sheet.act"
      >
        <template #icon><component :is="action.icon" /></template>
        {{ action.label }}
      </M3Button>
    </template>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import type { Component } from "vue";
import IconDownload from "~icons/material-symbols/download-rounded";
import IconInstall from "~icons/material-symbols/install-mobile-rounded";
import IconPause from "~icons/material-symbols/pause-rounded";
import IconResume from "~icons/material-symbols/play-arrow-rounded";
import IconRetry from "~icons/material-symbols/refresh-rounded";
import IconRestart from "~icons/material-symbols/restart-alt-rounded";
import IconCheck from "~icons/material-symbols/update-rounded";
import BrandMark from "@/shared/components/brand/BrandMark.vue";
import { formatBytes } from "@/shared/utils/format/format";
import { useUpdateSheet } from "../../composables/useUpdateSheet";
import UpdateProgress from "./UpdateProgress.vue";

/**
 * A new version of Capuchoo, from offer to install, in one sheet: what it is, how far it has come
 * and the one thing to do next. The mark in its corner is drawn by the download, its arrow landing
 * when the file is whole.
 */
const { t, locale } = useI18n();
const sheet = useUpdateSheet();
const offer = sheet.offer;
const step = sheet.step;

interface Action {
  label: string;
  icon: Component;
  disabled?: boolean;
}

const bundle = computed(() => offer.value?.kind === "bundle");
const size = computed(() => {
  const total = offer.value?.apk?.bytes ?? 0;
  return total > 0 ? formatBytes(total, locale.value) : null;
});
const drawn = computed(() =>
  step.value === "working" || step.value === "paused" ? (sheet.ratio.value ?? 0) : undefined,
);

const about = computed(() => {
  const parts = [t("selfUpdate.sheet.running", { version: sheet.status.value.version })];
  if (size.value) parts.push(size.value);
  if (offer.value?.required) parts.push(t("selfUpdate.sheet.required"));
  return parts.join(" · ");
});

const idle = computed(() => {
  const { checking, checkedAt, problem } = sheet.status.value;
  if (checking) return t("selfUpdate.checking");
  if (problem?.kind === "refused") return t("selfUpdate.refused", { reason: problem.detail });
  if (problem) return t("selfUpdate.sheet.unreachable");
  return t(checkedAt === null ? "selfUpdate.never" : "selfUpdate.sheet.nothing");
});

const problem = computed(() => {
  if (sheet.signedOut.value) return t("selfUpdate.sheet.signedOut");
  if (step.value === "blocked") return t("selfUpdate.sheet.conflict");
  if (step.value === "install" && sheet.refusedInstall.value !== null)
    return t("selfUpdate.sheet.notInstalled", { reason: sheet.refusedInstall.value });
  if (step.value !== "failed") return null;
  if (bundle.value)
    return t("selfUpdate.refused", { reason: sheet.status.value.problem?.detail ?? "" });
  const state = sheet.state.value;
  if (state.kind !== "failed") return null;
  if (state.reason === "other") return state.message ?? t("downloads.failed.other");
  return t(`downloads.failed.${state.reason}`);
});

const hint = computed(() => {
  if (step.value === "waiting") return t("selfUpdate.sheet.waiting");
  if (sheet.separate.value) return t("selfUpdate.sheet.separate");
  if (step.value !== "offer" && step.value !== "working") return null;
  return t(bundle.value ? "selfUpdate.sheet.restarts" : "selfUpdate.sheet.leave");
});

const action = computed<Action | null>(() => {
  switch (step.value) {
    case "nothing":
      return {
        label: t("selfUpdate.check"),
        icon: IconCheck,
        disabled: sheet.status.value.checking,
      };
    case "offer":
      if (bundle.value) return { label: t("selfUpdate.sheet.restart"), icon: IconRestart };
      return {
        label: size.value
          ? t("downloads.download", { size: size.value })
          : t("selfUpdate.sheet.download"),
        icon: IconDownload,
        disabled: sheet.signedOut.value,
      };
    case "working":
      return bundle.value ? null : { label: t("downloads.pause"), icon: IconPause };
    case "paused":
      return { label: t("downloads.resume"), icon: IconResume };
    case "failed":
      return { label: t("downloads.retry"), icon: IconRetry };
    case "install":
      return { label: t("downloads.install"), icon: IconInstall };
    case "waiting":
      return { label: t("downloads.install"), icon: IconInstall, disabled: true };
    default:
      return null;
  }
});
</script>
