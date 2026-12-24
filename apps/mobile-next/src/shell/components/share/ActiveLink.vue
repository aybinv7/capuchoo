<template>
  <div class="bevel flex flex-col gap-2 rounded-lg bg-surface-container py-2 ps-4 pe-2">
    <div class="flex items-center gap-1">
      <span class="mono type-body-medium min-w-0 flex-1 truncate text-on-surface" dir="ltr">
        {{ props.link.url }}
      </span>
      <M3IconButton :label="t('share.link.copy')" @click="emit('copy')">
        <i-ms-content-copy-outline-rounded />
      </M3IconButton>
      <M3IconButton :label="t('share.off.confirm')" :disabled="props.busy" @click="emit('turnOff')">
        <i-ms-link-off-rounded />
      </M3IconButton>
    </div>
    <p class="type-body-small m-0 pb-1 text-on-surface-variant">
      {{ t("share.link.until", { when: formatDateTime(props.link.expires_at, locale) }) }}
      ·
      {{ t("share.link.downloads", { count: props.link.downloads }, props.link.downloads) }}
    </p>
  </div>
</template>

<script setup lang="ts">
import type { ShareLink } from "@/domains/sharing/sharing.repository";
import { formatDateTime } from "@/shared/utils/format/format";

/** The link that already leads to what is picked, so sharing twice does not leave two behind. */
const props = defineProps<{ link: ShareLink; busy: boolean }>();
const emit = defineEmits<{ copy: []; turnOff: [] }>();
const { t, locale } = useI18n();
</script>
