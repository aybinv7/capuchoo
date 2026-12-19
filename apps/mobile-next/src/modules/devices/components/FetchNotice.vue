<template>
  <M3LinearProgress v-if="props.loading" class="mx-4" :wavy="false" :label="t('devices.loading')" />
  <p
    v-else-if="props.error"
    class="type-body-small m-0 flex items-center gap-2 px-6 text-rec"
    role="status"
  >
    <i-ms-cloud-off-outline-rounded class="size-4 shrink-0" />
    {{ props.error }}
  </p>
</template>

<script setup lang="ts">
/** Whether the page's fetch is running or why it failed, above rows that stay readable offline. */
const props = defineProps<{ loading: boolean; error: string | null }>();
const { t } = useI18n();
</script>
