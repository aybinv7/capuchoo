<template>
  <M3List variant="segmented" :label="t('share.what')">
    <M3ListItem
      v-for="option in props.options"
      :key="option.key"
      clickable
      :selected="option.key === props.selected"
      :headline="
        option.channelName === null
          ? t('share.target.build')
          : t('share.target.channel', { channel: option.channelName })
      "
      @click="emit('pick', option.key)"
    >
      <template #leading>
        <i-ms-radio-button-checked-rounded v-if="option.key === props.selected" />
        <i-ms-radio-button-unchecked-rounded v-else />
      </template>
      <template #supporting>
        <span class="mono" dir="ltr">
          {{ option.build.version_name }} ({{ option.build.version_code }})
        </span>
      </template>
      <template #trailing><EnvironmentTag :environment="option.environment" /></template>
    </M3ListItem>
  </M3List>
</template>

<script setup lang="ts">
import type { ShareOption } from "@/domains/sharing/shareOptions";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";

/** What people will get: one exact build, or whatever a channel serves when they open the link. */
const props = defineProps<{ options: readonly ShareOption[]; selected: string | null }>();
const emit = defineEmits<{ pick: [key: string] }>();
const { t } = useI18n();
</script>
