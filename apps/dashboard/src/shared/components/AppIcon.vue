<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { initials } from "../lib/initials";

const props = defineProps<{
  name: string;
  iconUrl?: string | null;
  class?: HTMLAttributes["class"];
  fallbackClass?: HTMLAttributes["class"];
}>();
</script>

<template>
  <Avatar :class="cn('size-8 rounded-lg', props.class)">
    <AvatarImage v-if="props.iconUrl" :src="props.iconUrl" alt="" class="object-cover" />
    <AvatarFallback
      :delay-ms="props.iconUrl ? 300 : 0"
      :class="cn('bg-muted rounded-[inherit] font-mono text-xs font-semibold', props.fallbackClass)"
      aria-hidden="true"
    >
      {{ initials(props.name) }}
    </AvatarFallback>
  </Avatar>
</template>
