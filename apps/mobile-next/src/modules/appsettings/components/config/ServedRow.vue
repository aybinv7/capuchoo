<template>
  <M3ListItem clickable :supporting="about" @click="emit('change')">
    <span class="flex min-w-0 items-center gap-2">
      <template v-if="props.channel">
        <EnvironmentTag :environment="props.channel.environment" />
        <span class="mono truncate" dir="ltr">{{ props.channel.name }}</span>
      </template>
      <template v-else>{{ t("config.default") }}</template>
    </span>
    <template #trailing>
      <span class="flex items-center gap-2">
        <ValueText
          class="max-w-36 truncate"
          :class="
            props.channel && !props.own
              ? 'text-on-surface-variant'
              : 'font-semibold text-on-surface'
          "
          :value="props.value"
        />
        <i-ms-lock-outline-rounded v-if="props.locked" class="size-5" />
        <i-ms-chevron-right-rounded v-else class="size-5 rtl:-scale-x-100" />
      </span>
    </template>
  </M3ListItem>
</template>

<script setup lang="ts">
import type { SettingChannel } from "@capuchoo/core";
import type { PropType } from "vue";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import { valueProp } from "./valueProp";
import ValueText from "./ValueText.vue";

/** What one channel is served, and whether that is its own value; no channel is the default. */
const props = defineProps({
  channel: { type: Object as PropType<SettingChannel | null>, default: null },
  value: valueProp,
  own: Boolean,
  locked: Boolean,
});
const emit = defineEmits<{ change: [] }>();
const { t } = useI18n();

const about = computed(() => {
  if (!props.channel) return t("config.defaultAbout");
  return t(props.own ? "config.ownValue" : "config.followsDefault");
});
</script>
