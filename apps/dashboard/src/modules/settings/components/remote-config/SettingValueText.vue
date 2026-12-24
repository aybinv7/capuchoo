<script setup lang="ts">
import type { SettingValue } from "@capuchoo/core";
import { cn } from "@/lib/utils";
import { valueWords } from "../../lib/remote-config/setting-words";

const props = defineProps<{ value: SettingValue | null; quiet?: boolean }>();
</script>

<template>
  <span
    :class="
      cn(
        'inline-flex min-w-0 items-center gap-1.5 text-sm tabular-nums',
        props.quiet || props.value === null ? 'text-muted-foreground' : 'font-medium',
      )
    "
    :title="typeof props.value === 'string' ? props.value : undefined"
  >
    <span
      v-if="typeof props.value === 'boolean'"
      :class="
        cn('size-1.5 shrink-0 rounded-full', props.value ? 'bg-success' : 'bg-muted-foreground/40')
      "
      aria-hidden="true"
    />
    <span class="truncate">{{ valueWords(props.value) }}</span>
  </span>
</template>
