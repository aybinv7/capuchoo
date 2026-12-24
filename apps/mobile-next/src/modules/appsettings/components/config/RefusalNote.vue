<template>
  <p
    class="type-body-medium m-0 flex items-start gap-3 rounded-lg bg-rec-container px-4 py-3 text-on-rec-container"
    role="alert"
  >
    <i-ms-warning-outline-rounded class="mt-0.5 size-5 shrink-0" />
    <span>{{ props.message }}</span>
  </p>
</template>

<script setup lang="ts">
/** Why the last try to save was refused, next to what was being saved. */
const props = defineProps<{ message: string }>();
</script>
