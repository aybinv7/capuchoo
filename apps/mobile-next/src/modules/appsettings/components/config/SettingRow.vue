<template>
  <M3ListItem clickable @click="emit('open')">
    <template #leading><component :is="KIND_ICONS[props.setting.kind]" /></template>
    <span class="mono break-words" dir="ltr">{{ props.setting.key }}</span>
    <template v-if="props.setting.description || own.length > 0" #supporting>
      <span class="flex flex-col gap-1">
        <span v-if="props.setting.description" class="line-clamp-2">
          {{ props.setting.description }}
        </span>
        <span
          v-for="channel in own"
          :key="channel.name"
          class="flex min-w-0 items-center gap-2 text-on-surface"
        >
          <EnvironmentTag :environment="channel.environment" />
          <span class="mono truncate" dir="ltr">{{ channel.name }}</span>
          <ValueText class="max-w-[50%] truncate" :value="channel.value" />
        </span>
      </span>
    </template>
    <template v-if="props.locked" #trailing>
      <ValueText class="max-w-28 truncate" :value="props.setting.default" />
    </template>
    <template v-else #action>
      <M3Switch
        v-if="props.setting.kind === 'boolean'"
        icons
        :model-value="props.setting.default === true"
        :label="t('config.change', { key: props.setting.key })"
        @update:model-value="emit('change', String($event))"
      />
      <M3Button
        v-else
        variant="tonal"
        size="s"
        :aria-label="t('config.change', { key: props.setting.key })"
        @click="emit('change')"
      >
        <ValueText class="max-w-24 truncate" :value="props.setting.default" />
      </M3Button>
    </template>
  </M3ListItem>
</template>

<script setup lang="ts">
import type { SettingChannel } from "@capuchoo/core";
import type { AppSetting } from "@/domains/appSettings/appSettings.mappers";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import { ownValue } from "../../utils/config/valueChange";
import { KIND_ICONS } from "./kindIcons";
import ValueText from "./ValueText.vue";

/**
 * One setting with the value every channel is served and those that have their own. The value is
 * the control: tapping it starts the change, a switch already flipped, and nothing moves until it
 * is saved. The rest of the row opens the setting.
 */
const props = defineProps<{
  setting: AppSetting;
  channels: readonly SettingChannel[];
  locked: boolean;
}>();
const emit = defineEmits<{ open: []; change: [start?: string] }>();
const { t } = useI18n();

const own = computed(() =>
  props.channels.flatMap((channel) => {
    const value = ownValue(props.setting, channel.name);
    return value === null ? [] : [{ ...channel, value }];
  }),
);
</script>
