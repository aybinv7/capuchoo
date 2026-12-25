<template>
  <M3ListItem :headline="target" multiline>
    <template #leading>
      <M3Shape
        :shape="props.rule.scope === 'device' ? 'circle' : 'cookie9Sided'"
        class="size-10"
        :class="
          live
            ? 'bg-live-container text-on-live-container'
            : 'bg-surface-container-highest text-on-surface-variant'
        "
      >
        <i-ms-phone-android-outline-rounded v-if="props.rule.scope === 'device'" class="size-5" />
        <i-ms-alt-route-rounded v-else class="size-5" />
      </M3Shape>
    </template>
    <template #supporting>
      <span class="flex flex-col gap-0.5">
        <span>{{ summary }}</span>
        <span v-if="live" class="type-label-medium text-live">
          {{ t("recording.liveUntil", { when: formatRelative(props.rule.live_until!, locale) }) }}
        </span>
      </span>
    </template>
    <template v-if="props.editable" #trailing>
      <span class="flex items-center gap-1">
        <M3IconButton
          v-if="live"
          :label="t('recording.endLive')"
          :disabled="props.busy"
          @click="emit('endLive', target)"
        >
          <i-ms-stop-circle-outline-rounded />
        </M3IconButton>
        <M3IconButton
          :label="t('recording.remove')"
          :disabled="props.busy"
          @click="emit('remove', target)"
        >
          <i-ms-delete-outline-rounded />
        </M3IconButton>
      </span>
    </template>
  </M3ListItem>
</template>

<script setup lang="ts">
import { deviceLabel } from "@/domains/fleet/fleet.mappers";
import type { RecordingRuleRow } from "@/domains/recording/recording.repository";
import { parsePatch } from "@/domains/recording/recordingPolicy";
import { formatRelative } from "@/shared/utils/format/format";

/** A channel's or a device's override: what it changes, whether it is live, and how to undo it. */
const props = defineProps<{
  rule: RecordingRuleRow;
  editable: boolean;
  busy: boolean;
  now: number;
}>();
const emit = defineEmits<{ remove: [target: string]; endLive: [target: string] }>();
const { t, locale } = useI18n();

const live = computed(
  () => !!props.rule.live_until && Date.parse(props.rule.live_until) > props.now,
);

const target = computed(() => {
  const rule = props.rule;
  if (rule.scope === "channel") return rule.channel_name ?? t("recording.unknownChannel");
  if (!rule.device_uuid) return t("recording.unknownDevice");
  return deviceLabel({
    id: rule.device_uuid,
    custom_id: rule.device_custom_id,
    device_name: rule.device_name,
    manufacturer: rule.device_manufacturer,
    model: rule.device_model,
    model_name: rule.device_model_name,
  });
});

const summary = computed(() => {
  const patch = parsePatch(props.rule.policy);
  const parts: string[] = [t(`recording.scope.${props.rule.scope}`)];
  if (patch.mode) parts.push(t(`recording.mode.${patch.mode}`));
  if (patch.ceiling)
    parts.push(t("recording.upTo", { mode: t(`recording.mode.${patch.ceiling}`) }));
  if (patch.wifiOnly !== undefined)
    parts.push(t(patch.wifiOnly ? "recording.wifiOnly" : "recording.anyNetwork"));
  return parts.join(" · ");
});
</script>
