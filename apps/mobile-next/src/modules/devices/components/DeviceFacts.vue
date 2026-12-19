<template>
  <dl class="m-0 divide-y divide-outline-variant overflow-hidden rounded-xl bg-surface-container">
    <div v-for="fact in props.facts" :key="fact.key" class="flex items-baseline gap-4 px-4 py-3">
      <dt class="type-label-large w-28 shrink-0 text-on-surface-variant">{{ fact.title }}</dt>
      <dd
        class="type-body-medium m-0 min-w-0 flex-1 break-words text-on-surface"
        :class="{ mono: fact.mono }"
        :dir="fact.mono ? 'ltr' : 'auto'"
      >
        {{ fact.value }}
      </dd>
    </div>
  </dl>
</template>

<script setup lang="ts">
export interface DeviceFact {
  key: string;
  title: string;
  value: string;
  mono?: boolean;
}

/** Facts about a device as label and value, one per row. */
const props = defineProps<{ facts: readonly DeviceFact[] }>();
</script>
