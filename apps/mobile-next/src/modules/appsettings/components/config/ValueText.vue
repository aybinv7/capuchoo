<template>
  <span v-if="words" :class="{ italic: props.value === null || props.value === '' }">
    {{ words }}
  </span>
  <span v-else class="mono" :dir="typeof props.value === 'number' ? 'ltr' : 'auto'">{{
    props.value
  }}</span>
</template>

<script setup lang="ts">
import { valueProp } from "./valueProp";

/** A value as a person reads it. None at all means the app uses the one built into it. */
const props = defineProps({ value: valueProp, follows: Boolean });
const { t } = useI18n();

const words = computed(() => {
  if (props.follows) return t("config.value.default");
  if (props.value === null) return t("config.value.builtIn");
  if (props.value === "") return t("config.value.empty");
  if (typeof props.value === "boolean")
    return t(props.value ? "config.value.on" : "config.value.off");
  return null;
});
</script>
