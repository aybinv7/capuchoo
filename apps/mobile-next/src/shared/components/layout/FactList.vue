<template>
  <dl
    class="m-0 flex flex-col divide-y divide-outline-variant overflow-hidden rounded-xl bg-surface-container"
  >
    <div v-for="fact in props.facts" :key="fact.key" class="flex flex-col gap-0.5 px-4 py-3">
      <dt class="type-label-medium text-on-surface-variant">{{ fact.title }}</dt>
      <dd
        class="type-body-large m-0 break-words text-on-surface"
        :class="fact.mono ? 'mono break-all' : ''"
        :dir="fact.mono ? 'ltr' : undefined"
      >
        {{ fact.value }}
      </dd>
    </div>
  </dl>
</template>

<script setup lang="ts">
export interface Fact {
  key: string;
  title: string;
  value: string;
  /** Code, a selector, an id: set in the mono face and always left to right. */
  mono?: boolean;
}

/** Labelled values in one card, read top to bottom - the facts of a moment, a device or a run. */
const props = defineProps<{ facts: readonly Fact[] }>();
</script>
