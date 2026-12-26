<script setup lang="ts">
import { computed } from "vue";
import ConfirmDialog from "@/shared/components/ConfirmDialog.vue";
import EnvBadge from "@/shared/components/EnvBadge.vue";
import { formatCount } from "@/shared/lib/format";
import { useAppStats } from "@/shared/queries/useAppStats";
import type { Channel } from "@/shared/types/release";
import type { FlagChange } from "../composables/useChannelFlags";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  channel: Channel;
  change: FlagChange | null;
  pending: boolean;
  error: unknown;
}>();
const emit = defineEmits<{ confirm: [] }>();

const { byChannel } = useAppStats(() => props.channel.app_id);
const devices = computed(() => byChannel.value.get(props.channel.id)?.devices ?? null);
const verb = computed(() => (props.change?.value ? "Turn on" : "Turn off"));
const effect = computed(() => {
  const change = props.change;
  if (!change) return "";
  return change.value ? change.flag.effect.on : change.flag.effect.off;
});
</script>

<template>
  <ConfirmDialog
    v-model:open="open"
    :title="`${verb} ${props.change?.flag.label ?? ''} on ${props.channel.name}?`"
    :description="effect"
    :confirm-label="verb"
    :destructive="props.change?.value === false"
    :pending="props.pending"
    :error="props.error"
    @confirm="emit('confirm')"
  >
    <div
      class="bg-surface flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm"
    >
      <span class="flex items-center gap-2 font-mono font-medium">
        {{ props.channel.name }}
        <EnvBadge :environment="props.channel.environment" />
      </span>
      <span v-if="devices !== null" class="text-muted-foreground">
        {{ formatCount(devices, true) }} {{ devices === 1 ? "device" : "devices" }} on this channel
      </span>
    </div>
  </ConfirmDialog>
</template>
