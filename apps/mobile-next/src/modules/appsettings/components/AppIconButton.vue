<template>
  <button
    v-if="props.editable"
    v-ripple
    type="button"
    class="app-icon-button m3-state press-over size-16 shrink-0 rounded-xl"
    :aria-label="t('appIcon.change')"
    @click="emit('change')"
  >
    <AppIconFace :url="props.url" :name="props.name" />
    <span
      class="absolute -end-1 -bottom-1 flex size-7 items-center justify-center rounded-full bg-primary text-on-primary ring-2 ring-surface"
      aria-hidden="true"
    >
      <M3LoadingIndicator v-if="props.busy" :label="t('appIcon.uploading')" class="size-4" />
      <i-ms-edit-rounded v-else class="size-4" />
    </span>
  </button>
  <AppIconFace v-else :url="props.url" :name="props.name" />
</template>

<script setup lang="ts">
import { vRipple } from "@cavulsqa/m3e-vue";
import AppIconFace from "./AppIconFace.vue";

/** The app's face on its settings page; for an admin it is also the way to change it. */
const props = defineProps<{ url: string | null; name: string; editable: boolean; busy: boolean }>();
const emit = defineEmits<{ change: [] }>();
const { t } = useI18n();
</script>

<style scoped>
.app-icon-button {
  border: 0;
  padding: 0;
  background: none;
  width: auto;
  font: inherit;
}
</style>
