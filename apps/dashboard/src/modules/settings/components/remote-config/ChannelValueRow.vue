<script setup lang="ts">
import type { Environment, SettingValue } from "@capuchoo/core";
import { Undo2 } from "@lucide/vue";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import EnvBadge from "@/shared/components/EnvBadge.vue";
import GateButton from "@/shared/components/GateButton.vue";
import type { Gate } from "@/shared/lib/gate";
import SettingValueText from "./SettingValueText.vue";

const props = defineProps<{
  name: string;
  /** Null for the default, which is no channel. */
  environment: Environment | null;
  value: SettingValue;
  /** Whether the value is this channel's own rather than the default. */
  own: boolean;
  nested?: boolean;
  gate: Gate;
}>();
const emit = defineEmits<{ change: []; clear: [] }>();
</script>

<template>
  <li class="flex items-center gap-3 px-3 py-2">
    <span :class="cn('flex min-w-0 flex-1 items-center gap-2', props.nested && 'pl-4')">
      <EnvBadge v-if="props.environment" :environment="props.environment" size="sm" />
      <span
        :class="cn('truncate', props.environment ? 'font-mono text-xs' : 'text-sm font-medium')"
        >{{ props.name }}</span
      >
    </span>
    <SettingValueText :value="props.value" :quiet="!props.own" class="max-w-40" />
    <span class="flex w-28 shrink-0 justify-end gap-1">
      <Button
        v-if="props.environment && props.own && props.gate.ok"
        variant="ghost"
        size="icon-sm"
        :aria-label="`${props.name} goes back to the default`"
        title="Back to the default"
        @click="emit('clear')"
      >
        <Undo2 />
      </Button>
      <GateButton variant="ghost" size="sm" :gate="props.gate" @click="emit('change')">
        {{ props.own ? "Change" : "Set" }}
      </GateButton>
    </span>
  </li>
</template>
