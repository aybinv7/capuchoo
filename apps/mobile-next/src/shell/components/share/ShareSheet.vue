<template>
  <M3BottomSheet
    :open="sheet.isOpen.value"
    :label="t('share.title')"
    @update:open="!$event && sheet.close()"
  >
    <template #header>
      <div class="flex min-h-12 items-center gap-4">
        <MonogramTile
          size="l"
          :name="app?.name ?? t('share.title')"
          :image="app?.icon_url ?? null"
        />
        <div class="flex min-w-0 flex-1 flex-col">
          <h2 class="type-title-large m-0 truncate text-on-surface">
            {{ app ? t("share.heading", { app: app.name }) : t("share.title") }}
          </h2>
          <span
            v-if="selected"
            class="mono type-body-small truncate text-on-surface-variant"
            dir="ltr"
          >
            {{ selected.build.version_name }} ({{ selected.build.version_code }}) · {{ size }}
          </span>
        </div>
      </div>
    </template>

    <M3Skeleton v-if="!sheet.loaded.value" :label="t('share.loading')" class="px-6">
      <M3SkeletonBlock height="116px" shape="rounded" />
    </M3Skeleton>
    <div v-else-if="selected" class="flex flex-col gap-5 px-6">
      <ShareOptionList
        v-if="sheet.options.value.length > 1"
        :options="sheet.options.value"
        :selected="selected.key"
        @pick="sheet.pick"
      />

      <p
        v-if="selected.block"
        class="type-body-medium m-0 flex items-start gap-3 rounded-lg bg-surface-container px-4 py-3 text-on-surface-variant"
        role="note"
      >
        <i-ms-lock-outline-rounded class="mt-0.5 size-5 shrink-0" />
        {{ t(`share.blocked.${selected.block}`) }}
      </p>
      <template v-else-if="existing">
        <ActiveLink
          :link="existing"
          :busy="sheet.links.turningOff.value !== null"
          @copy="sheet.copyLink(existing)"
          @turn-off="sheet.links.turnOff(existing)"
        />
        <M3Button
          variant="text"
          size="s"
          class="-mt-3 self-start"
          @click="sheet.another.value = true"
        >
          <template #icon><i-ms-add-link-rounded /></template>
          {{ t("share.link.another") }}
        </M3Button>
      </template>
      <div v-else class="flex flex-col gap-3">
        <ExpiryPicker v-model="sheet.days.value" :disabled="sheet.links.creating.value" />
        <p class="type-body-small m-0 text-on-surface-variant">
          {{ t(`share.about.${selected.target}`) }}
        </p>
      </div>

      <div v-if="progress" class="flex flex-col gap-1.5">
        <M3LinearProgress
          :value="progress.ratio ?? undefined"
          :wavy="false"
          :label="t('downloads.progress', { percent: formatPercent(progress.ratio, locale) })"
        />
        <span class="type-label-medium text-on-surface-variant">
          {{ t("share.file.fetching", { bytes: formatBytes(progress.bytes, locale), size }) }}
        </span>
      </div>
    </div>
    <p v-else class="type-body-medium m-0 px-6 text-on-surface-variant">
      {{ t("share.nothing") }}
    </p>

    <template v-if="selected || !sheet.loaded.value" #footer>
      <div class="flex flex-col gap-2">
        <M3Button
          v-if="!selected?.block"
          size="m"
          class="w-full"
          :disabled="!selected || sheet.links.creating.value"
          @click="sheet.sendLink"
        >
          <template #icon><i-ms-link-rounded /></template>
          {{
            sheet.links.creating.value
              ? t("share.link.making")
              : t(existing ? "share.link.send" : "share.link.make")
          }}
        </M3Button>
        <M3Button v-if="progress" variant="tonal" size="m" class="w-full" @click="file.pause">
          <template #icon><i-ms-pause-rounded /></template>
          {{ t("downloads.pause") }}
        </M3Button>
        <M3Button
          v-else
          :variant="selected?.block ? 'filled' : 'tonal'"
          size="m"
          class="w-full"
          :disabled="!selected || !file.available || file.sending.value"
          @click="file.send"
        >
          <template #icon><i-ms-android-rounded /></template>
          {{
            file.state.value.kind === "ready"
              ? t("share.file.send")
              : t("share.file.sendSize", { size })
          }}
        </M3Button>
        <p
          v-if="!file.available"
          class="type-body-small m-0 text-center text-on-surface-variant"
          role="note"
        >
          {{ t("share.file.web") }}
        </p>
      </div>
    </template>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import MonogramTile from "@/shared/components/identity/MonogramTile.vue";
import { formatBytes, formatPercent } from "@/shared/utils/format/format";
import { useShareSheet } from "../../composables/useShareSheet";
import ActiveLink from "./ActiveLink.vue";
import ExpiryPicker from "./ExpiryPicker.vue";
import ShareOptionList from "./ShareOptionList.vue";

/**
 * Sharing an app with someone who has no account here, in one sheet: pick what they get, then send
 * a link that expires or the APK itself. A link that already leads there is offered again instead
 * of making a second one. The file comes from the download library, fetched first when needed.
 */
const { t, locale } = useI18n();
const sheet = useShareSheet();
const app = sheet.app;
const selected = sheet.selected;
const existing = sheet.existing;
const file = sheet.file;
const size = computed(() => formatBytes(selected.value?.build.size_bytes ?? 0, locale.value));
const progress = computed(() => {
  const state = file.state.value;
  return state.kind === "downloading" ? state : null;
});
</script>
