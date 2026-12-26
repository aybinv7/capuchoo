<script setup lang="ts">
import { computed } from "vue";
import { useCatalog } from "../../queries/useCatalog";
import type { Channel } from "../../types/release";
import type { DeliveryDialogController } from "../composables/useDeliveryDialogs";
import DeliverDialog from "./DeliverDialog.vue";
import PauseDialog from "./PauseDialog.vue";
import PromoteDialog from "./PromoteDialog.vue";
import RollbackDialog from "./RollbackDialog.vue";

const props = defineProps<{ controller: DeliveryDialogController }>();

const state = computed(() => props.controller.state);
const { channels } = useCatalog(() => state.value.channel?.app_id ?? "");
const latest = (chosen: Channel | null) =>
  chosen ? (channels.value.find((entry) => entry.id === chosen.id) ?? chosen) : null;
const channel = computed(() => latest(state.value.channel));
const source = computed(() => latest(state.value.source));
</script>

<template>
  <DeliverDialog
    :open="state.active === 'deliver'"
    :channel="channel"
    :artefact-id="state.artefactId"
    :kind="state.kind"
    @update:open="props.controller.setOpen('deliver', $event)"
  />
  <PromoteDialog
    :open="state.active === 'promote'"
    :source="source"
    :channel="channel"
    @update:open="props.controller.setOpen('promote', $event)"
  />
  <RollbackDialog
    :open="state.active === 'rollback'"
    :channel="channel"
    :kind="state.kind"
    @update:open="props.controller.setOpen('rollback', $event)"
  />
  <PauseDialog
    :open="state.active === 'pause'"
    :channel="channel"
    @update:open="props.controller.setOpen('pause', $event)"
  />
</template>
