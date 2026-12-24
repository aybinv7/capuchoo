<template>
  <span class="flex min-w-0 items-center gap-2">
    <ValueText
      class="line-clamp-2 min-w-0 break-words text-on-surface-variant"
      :value="props.from"
      :follows="props.fromDefault"
    />
    <i-ms-arrow-right-alt-rounded
      class="size-5 shrink-0 text-on-surface-variant rtl:-scale-x-100"
      role="img"
      :aria-label="t('config.effects.becomes')"
    />
    <ValueText
      class="line-clamp-2 min-w-0 break-words font-semibold text-on-surface"
      :value="props.to"
      :follows="props.toDefault"
    />
  </span>
</template>

<script setup lang="ts">
import { valueProp } from "./valueProp";
import ValueText from "./ValueText.vue";

/** From one value to another; either side can be "the default" instead of a value. */
const props = defineProps({
  from: valueProp,
  to: valueProp,
  fromDefault: Boolean,
  toDefault: Boolean,
});
const { t } = useI18n();
</script>
