<template>
  <M3Button
    variant="tonal"
    size="xs"
    class="bg-mark-container text-on-mark-container"
    :aria-label="t('access.viewingAs', { role: roleName })"
    @click="emit('open')"
  >
    <template #icon><i-ms-visibility-outline-rounded /></template>
    {{ roleName }}
  </M3Button>
</template>

<script setup lang="ts">
import type { AppRole } from "@capuchoo/core";

/**
 * The mark of a local role override, on every bar while it holds. A free switch can show buttons
 * the server will refuse; without this the refusal looks like a bug instead of a choice.
 */
const props = defineProps<{ role: AppRole }>();
const emit = defineEmits<{ open: [] }>();
const { t } = useI18n();
const roleName = computed(() => t(`roles.${props.role}`));
</script>
