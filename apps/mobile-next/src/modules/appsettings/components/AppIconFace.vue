<template>
  <img
    v-if="props.url"
    :src="props.url"
    alt=""
    class="size-16 shrink-0 rounded-xl object-cover"
    decoding="async"
  />
  <M3Shape
    v-else
    shape="cookie9Sided"
    class="size-16 shrink-0 bg-select-container text-on-select-container"
  >
    <span class="type-headline-small" aria-hidden="true">{{ props.name.charAt(0) }}</span>
  </M3Shape>
</template>

<script setup lang="ts">
const props = defineProps<{ url: string | null; name: string }>();
</script>
