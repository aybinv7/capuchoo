<template>
  <M3ListItem
    :clickable="props.clickable"
    :selected="props.selected"
    :multiline="crowded"
    class="build-row"
    @click="emit('open')"
  >
    <template #leading>
      <M3Shape
        :shape="props.kind === 'native' ? 'square' : 'circle'"
        class="size-10"
        :class="
          serving
            ? 'bg-live-container text-on-live-container'
            : 'bg-surface-container-highest text-on-surface-variant'
        "
      >
        <i-ms-android-rounded v-if="props.kind === 'native'" class="size-5" />
        <i-ms-web-rounded v-else class="size-5" />
      </M3Shape>
    </template>
    <template #default>
      <span class="flex items-center gap-2">
        <span class="mono type-title-small truncate text-on-surface" dir="ltr">{{ title }}</span>
        <EnvironmentTag v-if="props.context === 'catalog'" :environment="props.flavour" />
        <span
          v-else
          class="mono type-label-small inline-flex h-5 shrink-0 items-center rounded-xs bg-surface-container-highest px-1.5 text-on-surface-variant uppercase"
          >{{
            t(props.kind === "native" ? "builds.kindShort.native" : "builds.kindShort.bundle")
          }}</span
        >
        <i-ms-priority-high-rounded
          v-if="props.required"
          class="size-4 text-warning"
          :aria-label="t('builds.required')"
        />
      </span>
    </template>
    <template #supporting>
      <span class="flex items-center gap-x-2 gap-y-1" :class="{ 'flex-wrap': crowded }">
        <span class="shrink-0">{{ meta }}</span>
        <span
          v-for="name in props.channels"
          :key="name"
          class="mono type-label-small truncate rounded-full bg-live-container px-2 text-on-live-container"
          dir="ltr"
          >{{ name }}</span
        >
      </span>
    </template>
    <template v-if="$slots.trailing" #trailing><slot name="trailing" /></template>
  </M3ListItem>
</template>

<script setup lang="ts">
import { formatBytes, formatClock, formatRelative } from "@/shared/utils/format/format";

/**
 * One build, native APK or OTA bundle: the version first, in mono because it is an identifier,
 * then its flavour, then when and how big - and the channels serving it now, in the live signal,
 * because "is this what people run" is the question a build list exists to answer.
 *
 * In a `timeline` the environment is already chosen above the list and the day is its section, so
 * the row names its kind instead and gives the time of day rather than "3 days ago".
 *
 * The row is as tall as its two lines, and grows only when the tags of a build on several channels
 * wrap to a third.
 */
const props = withDefaults(
  defineProps<{
    context?: "catalog" | "timeline";
    kind: "native" | "bundle";
    versionName: string;
    versionCode?: number | null;
    flavour: "dev" | "staging" | "prod" | null;
    createdAt: string;
    sizeBytes: number;
    channels: readonly string[];
    required?: boolean;
    clickable?: boolean;
    selected?: boolean;
  }>(),
  { context: "catalog" },
);
const emit = defineEmits<{ open: [] }>();
const { t, locale } = useI18n();

const serving = computed(() => props.channels.length > 0);
const crowded = computed(() => props.channels.length > 1);
const title = computed(() =>
  props.versionCode != null ? `${props.versionName} (${props.versionCode})` : props.versionName,
);
const when = computed(() =>
  props.context === "timeline"
    ? formatClock(props.createdAt, locale.value)
    : formatRelative(props.createdAt, locale.value),
);
const meta = computed(() => `${when.value} · ${formatBytes(props.sizeBytes, locale.value)}`);
</script>

<style scoped>
.build-row :deep(.m3-list-item__surface) {
  min-height: 72px;
  align-items: center;
}
</style>
