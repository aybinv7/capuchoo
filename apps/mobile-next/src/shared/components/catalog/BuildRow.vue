<template>
  <M3ListItem
    :clickable="props.clickable"
    :selected="props.selected"
    multiline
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
        <EnvironmentTag :environment="props.flavour" />
        <i-ms-priority-high-rounded
          v-if="props.required"
          class="size-4 text-warning"
          :aria-label="t('builds.required')"
        />
      </span>
    </template>
    <template #supporting>
      <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>{{ meta }}</span>
        <span
          v-for="name in props.channels"
          :key="name"
          class="mono type-label-small rounded-full bg-live-container px-2 text-on-live-container"
          dir="ltr"
          >{{ name }}</span
        >
      </span>
    </template>
    <template v-if="$slots.trailing" #trailing><slot name="trailing" /></template>
  </M3ListItem>
</template>

<script setup lang="ts">
import { formatBytes, formatRelative } from "@/shared/utils/format/format";

/**
 * One build, native APK or OTA bundle: the version first, in mono because it is an identifier,
 * then its flavour, then when and how big - and the channels serving it now, in the live signal,
 * because "is this what people run" is the question a build list exists to answer.
 */
const props = defineProps<{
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
}>();
const emit = defineEmits<{ open: [] }>();
const { t, locale } = useI18n();

const serving = computed(() => props.channels.length > 0);
const title = computed(() =>
  props.versionCode != null ? `${props.versionName} (${props.versionCode})` : props.versionName,
);
const meta = computed(
  () =>
    `${formatRelative(props.createdAt, locale.value)} · ${formatBytes(props.sizeBytes, locale.value)}`,
);
</script>
