<template>
  <div class="replay-controls pointer-events-none absolute inset-0">
    <div class="replay-controls__top flex items-center justify-between gap-2">
      <M3IconButton
        class="pointer-events-auto"
        variant="tonal"
        :label="t('shell.back')"
        @click="emit('back')"
      >
        <i-ms-arrow-back-rounded class="rtl:-scale-x-100" />
      </M3IconButton>
      <div class="pointer-events-auto flex items-center gap-1">
        <slot name="actions" />
      </div>
    </div>
    <M3IconButton
      class="replay-controls__fullscreen pointer-events-auto"
      variant="tonal"
      :label="props.fullscreen ? t('replay.fullscreen.exit') : t('replay.fullscreen.enter')"
      @click="emit('fullscreen', !props.fullscreen)"
    >
      <i-ms-fullscreen-exit-rounded v-if="props.fullscreen" />
      <i-ms-fullscreen-rounded v-else />
    </M3IconButton>
  </div>
</template>

<script setup lang="ts">
/**
 * What floats over the replay in place of an app bar: back and the session's actions in the top
 * corners, beside the recorded phone rather than over it, and the fullscreen switch at the bottom
 * end. Tonal so they read on any frame of the video; the layer between them lets taps through.
 */
const props = defineProps<{ fullscreen: boolean }>();
const emit = defineEmits<{ back: []; fullscreen: [on: boolean] }>();
const { t } = useI18n();
</script>

<style scoped>
.replay-controls__top {
  padding: calc(env(safe-area-inset-top) + 8px) 12px 0;
}
.replay-controls__fullscreen {
  position: absolute;
  inset-block-end: 8px;
  inset-inline-end: 12px;
}
</style>
