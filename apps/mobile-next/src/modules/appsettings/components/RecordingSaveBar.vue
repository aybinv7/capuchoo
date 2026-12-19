<template>
  <Transition name="save-bar">
    <div
      v-if="props.count > 0"
      class="save-bar bevel-strong flex items-center gap-2 rounded-xl bg-inverse-surface ps-5 pe-2 py-2 text-inverse-on-surface shadow-3"
      role="region"
      :aria-label="t('recording.unsaved', { count: props.count })"
    >
      <span class="type-label-large min-w-0 flex-1 truncate">
        {{ t("recording.unsaved", { count: props.count }) }}
      </span>
      <M3Button
        variant="text"
        size="s"
        class="save-bar__discard"
        :disabled="props.busy"
        @click="emit('discard')"
      >
        {{ t("recording.discardShort") }}
      </M3Button>
      <M3Button
        variant="filled"
        size="s"
        class="save-bar__save"
        :disabled="props.busy"
        @click="emit('save')"
      >
        <M3LoadingIndicator v-if="props.busy" :label="t('recording.saving')" class="size-5" />
        <span v-else>{{ t("recording.confirm.save") }}</span>
      </M3Button>
    </div>
  </Transition>
</template>

<script setup lang="ts">
/**
 * Appears with the first unsaved change, in the inverse surface a snackbar uses, so it reads as
 * "something is pending" rather than as part of the form. Save opens the confirmation; Discard
 * puts the draft back to what devices run.
 */
const props = defineProps<{ count: number; busy: boolean }>();
const emit = defineEmits<{ save: []; discard: [] }>();
const { t } = useI18n();
</script>

<style scoped>
.save-bar {
  width: min(calc(100vw - 32px), 560px);
}
.save-bar__discard {
  color: var(--md-sys-color-inverse-on-surface);
}
.save-bar__save {
  background: var(--md-sys-color-inverse-primary);
  color: var(--md-sys-color-primary);
}
.save-bar-enter-active,
.save-bar-leave-active {
  transition:
    transform var(--md-sys-motion-spring-fast-spatial-duration)
      var(--md-sys-motion-spring-fast-spatial),
    opacity var(--md-sys-motion-spring-fast-effects-duration)
      var(--md-sys-motion-spring-fast-effects);
}
.save-bar-enter-from,
.save-bar-leave-to {
  opacity: 0;
  transform: translateY(24px);
}
</style>
