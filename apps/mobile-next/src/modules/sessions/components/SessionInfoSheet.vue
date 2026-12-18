<template>
  <M3BottomSheet
    :open="props.open"
    :title="props.title"
    :label="t('replay.facts')"
    @update:open="emit('update:open', $event)"
  >
    <div class="flex flex-col gap-3 pb-4">
      <M3Card v-if="props.session.note" variant="filled" class="bevel mx-4 flex flex-col gap-1 p-4">
        <span class="type-label-medium text-on-surface-variant">{{ t("replay.note") }}</span>
        <p class="type-body-large m-0 text-on-surface">{{ props.session.note }}</p>
      </M3Card>
      <M3List variant="segmented" inset>
        <M3ListItem :headline="t('replay.device')" :supporting="props.session.device_id">
          <template #leading><i-ms-phone-android-outline-rounded /></template>
        </M3ListItem>
        <M3ListItem :headline="t('replay.build')" :supporting="build">
          <template #leading><i-ms-deployed-code-outline-rounded /></template>
        </M3ListItem>
        <M3ListItem :headline="t('replay.recorded')" :supporting="props.recorded">
          <template #leading><i-ms-schedule-outline-rounded /></template>
        </M3ListItem>
      </M3List>
    </div>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import type { ServerRecording } from "@/shared/api/types";

/** The session's facts and the note its reporter left, one tap away instead of a scroll away. */
const props = defineProps<{
  open: boolean;
  /** The device the session was recorded on, which the replay's own bar leaves to the screen. */
  title: string;
  session: ServerRecording;
  recorded: string;
}>();
const emit = defineEmits<{ "update:open": [open: boolean] }>();
const { t } = useI18n();

const build = computed(() =>
  [props.session.version_name ? `v${props.session.version_name}` : null, props.session.channel]
    .filter(Boolean)
    .join(" · "),
);
</script>
