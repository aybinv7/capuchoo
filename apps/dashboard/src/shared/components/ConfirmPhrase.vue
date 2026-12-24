<script setup lang="ts">
import { Input } from "@/components/ui/input";

/** The words a person types out before something that is hard to take back. */
const typed = defineModel<string>({ required: true });
defineProps<{ phrase: string }>();
</script>

<template>
  <label class="block space-y-1.5 text-sm">
    <span class="text-muted-foreground block">
      Type <code class="text-foreground font-mono">{{ phrase }}</code> to confirm
    </span>
    <Input v-model="typed" autocomplete="off" spellcheck="false" class="font-mono" />
  </label>
</template>
