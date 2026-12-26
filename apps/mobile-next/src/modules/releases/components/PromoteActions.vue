<template>
  <div v-if="props.routes.length > 0" class="flex flex-col gap-2">
    <M3Button
      v-for="route in props.routes"
      :key="route.target.channel.id"
      class="w-full"
      :variant="props.variant"
      :disabled="props.disabled"
      @click="emit('promote', route)"
    >
      <template #icon><i-ms-keyboard-double-arrow-up-rounded /></template>
      <span class="truncate">{{ t("promote.to", { channel: route.target.channel.name }) }}</span>
    </M3Button>
  </div>
</template>

<script setup lang="ts">
import type { PromotionRoute } from "../utils/promotion";

/** One button for each channel a release may move on to; nothing when it has nowhere to go. */
const props = withDefaults(
  defineProps<{
    routes: readonly PromotionRoute[];
    disabled?: boolean;
    variant?: "filled" | "tonal";
  }>(),
  { variant: "tonal" },
);
const emit = defineEmits<{ promote: [route: PromotionRoute] }>();
const { t } = useI18n();
</script>
