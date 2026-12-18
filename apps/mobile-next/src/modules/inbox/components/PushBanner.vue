<template>
  <M3Card v-if="copy" variant="filled" class="bevel mx-4 mb-3 flex flex-col gap-3 p-4">
    <div class="flex items-start gap-3">
      <M3Shape
        shape="cookie6Sided"
        class="size-10 shrink-0 bg-tertiary-container text-on-tertiary-container"
      >
        <i-ms-notifications-active-outline-rounded class="size-5" />
      </M3Shape>
      <div class="flex min-w-0 flex-col gap-0.5">
        <span class="type-title-small text-on-surface">{{ copy.title }}</span>
        <span class="type-body-small text-on-surface-variant">{{ copy.text }}</span>
      </div>
    </div>
    <M3Button
      v-if="props.permission === 'prompt'"
      variant="tonal"
      class="self-end"
      @click="emit('enable')"
    >
      {{ t("inbox.push.enable") }}
    </M3Button>
  </M3Card>
</template>

<script setup lang="ts">
import type { PushPermission } from "@/shared/push/pushControl";

/**
 * Says why this phone does not buzz, only when it does not: an offer to turn push on, or the
 * reason it cannot be. Silent once push works, and in a browser where it never will.
 */
const props = defineProps<{ permission: PushPermission }>();
const emit = defineEmits<{ enable: [] }>();
const { t } = useI18n();

const copy = computed(() => {
  switch (props.permission) {
    case "prompt":
      return { title: t("inbox.push.promptTitle"), text: t("inbox.push.promptText") };
    case "denied":
      return { title: t("inbox.push.deniedTitle"), text: t("inbox.push.deniedText") };
    case "unconfigured":
      return { title: t("inbox.push.unconfiguredTitle"), text: t("inbox.push.unconfiguredText") };
    case "failed":
      return { title: t("inbox.push.failedTitle"), text: t("inbox.push.failedText") };
    default:
      return null;
  }
});
</script>
