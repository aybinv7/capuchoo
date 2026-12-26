<script setup lang="ts">
import { computed } from "vue";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import type { Channel } from "@/shared/types/release";
import { useChannelFlags } from "../composables/useChannelFlags";
import { DELIVERY_FLAGS } from "../lib/channel-flags";
import ChannelFlagConfirm from "./ChannelFlagConfirm.vue";

const props = defineProps<{ channel: Channel; disabled: boolean }>();

const flags = useChannelFlags(() => props.channel);
const asking = computed({
  get: () => flags.asked.value !== null,
  set: (open) => {
    if (!open) flags.asked.value = null;
  },
});
</script>

<template>
  <div class="divide-y rounded-lg border">
    <Field
      v-for="flag in DELIVERY_FLAGS"
      :key="flag.key"
      orientation="horizontal"
      class="px-3 py-3"
    >
      <FieldContent>
        <FieldLabel :for="`flag-${flag.key}`">{{ flag.label }}</FieldLabel>
        <FieldDescription class="text-xs">{{ flag.description }}</FieldDescription>
      </FieldContent>
      <Switch
        :id="`flag-${flag.key}`"
        :model-value="props.channel[flag.key]"
        :disabled="props.disabled || flags.pending.value"
        @update:model-value="flags.change(flag, $event)"
      />
    </Field>
  </div>
  <ChannelFlagConfirm
    v-model:open="asking"
    :channel="props.channel"
    :change="flags.asked.value"
    :pending="flags.pending.value"
    :error="flags.error.value"
    @confirm="flags.confirm"
  />
</template>
