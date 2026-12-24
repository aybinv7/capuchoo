<template>
  <M3ListItem clickable :disabled="props.busy" :headline="target" multiline @click="emit('manage')">
    <template #leading>
      <M3Shape
        :shape="props.link.target === 'channel' ? 'cookie9Sided' : 'square'"
        class="size-10 bg-surface-container-highest text-on-surface-variant"
      >
        <i-ms-alt-route-rounded v-if="props.link.target === 'channel'" class="size-5" />
        <i-ms-android-rounded v-else class="size-5" />
      </M3Shape>
    </template>
    <template #supporting>
      <span class="flex flex-col gap-0.5">
        <span>
          {{ t("share.links.left", { when: formatRelative(props.link.expires_at, locale) }) }} ·
          {{ t("share.link.downloads", { count: props.link.downloads }, props.link.downloads) }}
        </span>
        <span v-if="props.link.created_by" class="type-body-small truncate">
          {{
            t("share.links.by", {
              who: props.link.created_by,
              when: formatRelative(props.link.created_at, locale),
            })
          }}
        </span>
      </span>
    </template>
    <template #trailing>
      <span class="flex items-center gap-2">
        <EnvironmentTag :environment="props.link.environment" />
        <M3LoadingIndicator v-if="props.busy" :label="t('share.off.confirm')" class="size-6" />
        <i-ms-more-vert-rounded v-else :aria-label="t('share.links.manage')" />
      </span>
    </template>
  </M3ListItem>
</template>

<script setup lang="ts">
import type { ShareLink } from "@/domains/sharing/sharing.repository";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import { formatRelative } from "@/shared/utils/format/format";

/** One link that still works: what it leads to, when it ends, how often it was used and by whom. */
const props = defineProps<{ link: ShareLink; busy: boolean }>();
const emit = defineEmits<{ manage: [] }>();
const { t, locale } = useI18n();

const target = computed(() => {
  const link = props.link;
  if (link.target === "channel")
    return link.channel_name
      ? t("share.links.channel", { channel: link.channel_name })
      : t("share.links.removedChannel");
  return link.version_name ? `${link.version_name} (${link.version_code})` : t("builds.title");
});
</script>
