<template>
  <div class="flex min-h-14 items-center justify-between gap-4 px-4 py-2.5">
    <dt class="type-body-medium shrink-0 text-on-surface-variant">{{ props.label }}</dt>
    <dd class="m-0 flex min-w-0 items-center gap-1">
      <span class="flex min-w-0 flex-col items-end text-end">
        <span
          class="type-body-medium flex max-w-full items-center gap-1.5"
          :class="[props.mono ? 'mono' : '', TONES[props.tone]]"
          :dir="props.mono ? 'ltr' : undefined"
        >
          <slot name="icon" />
          <span class="truncate">{{ props.value }}</span>
        </span>
        <span v-if="props.hint" class="type-body-small max-w-full truncate text-on-surface-variant">
          {{ props.hint }}
        </span>
      </span>
      <slot name="action" />
    </dd>
  </div>
</template>

<script setup lang="ts">
/** One fact about a build: its name on the start side, the value - and its hint - on the end. */
const props = withDefaults(
  defineProps<{
    label: string;
    value: string;
    hint?: string;
    mono?: boolean;
    tone?: "neutral" | "warning" | "success";
  }>(),
  { hint: undefined, mono: false, tone: "neutral" },
);

const TONES = {
  neutral: "text-on-surface",
  warning: "text-warning",
  success: "text-success",
} as const;
</script>
