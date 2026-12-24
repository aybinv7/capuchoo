<template>
  <M3Card variant="filled" class="bevel flex flex-col gap-3 p-4">
    <div class="flex items-center gap-3">
      <M3Shape :shape="SHAPES[props.item.state.kind]" class="size-10 shrink-0" :class="TONES[tone]">
        <i-ms-check-rounded v-if="tone === 'installed'" class="size-5" />
        <i-ms-download-rounded v-else-if="props.item.state.kind === 'downloading'" class="size-5" />
        <i-ms-android-rounded v-else class="size-5" />
      </M3Shape>
      <div class="flex min-w-0 flex-1 flex-col">
        <span class="flex items-center gap-2">
          <span class="mono type-title-small truncate text-on-surface" dir="ltr">{{
            version
          }}</span>
          <EnvironmentTag :environment="props.item.row.flavour" />
        </span>
        <span class="type-body-small truncate text-on-surface-variant">{{ status }}</span>
      </div>
      <M3IconButton :label="t('share.title')" @click="emit('share')">
        <i-ms-share-outline-rounded />
      </M3IconButton>
    </div>
    <DownloadAction
      :state="props.item.state"
      :size="size"
      :busy="props.busy"
      @download="emit('download')"
      @cancel="emit('cancel')"
      @install="emit('install')"
      @uninstall="emit('uninstall')"
      @open="emit('open')"
      @remove="emit('remove')"
    />
  </M3Card>
</template>

<script setup lang="ts">
import type { MaterialShapeName } from "@cavulsqa/m3e";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import DownloadAction from "@/shared/components/downloads/DownloadAction.vue";
import type { DownloadState } from "@/shared/downloads/downloadState";
import { formatBytes, formatRelative } from "@/shared/utils/format/format";
import type { LibraryItem } from "../composables/useLibrary";

/** One file in the library, with the only next step it allows. */
const props = defineProps<{ item: LibraryItem; busy?: boolean }>();
const emit = defineEmits<{
  download: [];
  cancel: [];
  install: [];
  uninstall: [];
  open: [];
  remove: [];
  share: [];
}>();
const { t, locale } = useI18n();

const version = computed(() => `${props.item.row.version_name} (${props.item.row.version_code})`);
const size = computed(() =>
  formatBytes(props.item.row.expected_bytes || props.item.row.bytes, locale.value),
);
const tone = computed(() => {
  const state = props.item.state;
  if (state.kind === "ready" && state.install === "this") return "installed";
  if (state.kind === "ready" && (state.install === "conflict" || state.install === "newer"))
    return "warning";
  if (state.kind === "failed") return "failed";
  if (state.kind === "ready") return "ready";
  return "neutral";
});
const status = computed(() => {
  const state = props.item.state;
  const when = formatRelative(props.item.row.updated_at, locale.value);
  if (state.kind === "ready") return `${t(`downloads.relation.${state.install}`)} · ${when}`;
  return `${t(`downloads.status.${state.kind}`)} · ${when}`;
});

const SHAPES: Record<DownloadState["kind"], MaterialShapeName> = {
  none: "circle",
  downloading: "cookie9Sided",
  paused: "square",
  failed: "square",
  ready: "cookie6Sided",
};
const TONES = {
  installed: "bg-success-container text-on-success-container",
  ready: "bg-live-container text-on-live-container",
  warning: "bg-warning-container text-on-warning-container",
  failed: "bg-rec-container text-on-rec-container",
  neutral: "bg-surface-container-highest text-on-surface",
} as const;
</script>
