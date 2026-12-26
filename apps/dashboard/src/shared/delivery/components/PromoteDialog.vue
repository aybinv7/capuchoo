<script setup lang="ts">
import { ArrowRight, ChevronsUp, Smartphone } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import { toast } from "vue-sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import ConfirmPhrase from "../../components/ConfirmPhrase.vue";
import EnvBadge from "../../components/EnvBadge.vue";
import ErrorNotice from "../../components/ErrorNotice.vue";
import { formatCount } from "../../lib/format";
import type { Artefact, Channel } from "../../types/release";
import { useChannelDelivery } from "../composables/useChannelDelivery";
import { useDeliveryActions } from "../composables/useDeliveryActions";
import { usePromotion } from "../composables/usePromotion";
import { deliveredText } from "../lib/outcome";
import DeliveryNotices from "./DeliveryNotices.vue";
import PromotionMove from "./PromotionMove.vue";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  /** The channel whose release is promoted. */
  source: Channel | null;
  /** The channel that takes it over. */
  channel: Channel | null;
}>();

const context = useChannelDelivery(() => props.channel);
const promotion = usePromotion(
  () => props.source,
  () => props.channel,
  context.catalog,
);
const { point } = useDeliveryActions(context.appId);

const reason = ref("");
const typed = ref("");

watch(open, (value) => {
  if (!value) return;
  point.reset();
  promotion.reset();
  reason.value = "";
  typed.value = "";
});

const needsTypedName = computed(() => props.channel?.environment === "prod");
const canSubmit = computed(
  () =>
    promotion.accepted.value &&
    context.gate.value.ok &&
    !point.isPending.value &&
    (!needsTypedName.value || typed.value.trim() === props.channel?.name),
);
const servedBy = (artefact: Artefact) =>
  artefact.kind === "ota" ? context.current.value.bundle : context.current.value.native;

function submit() {
  const channel = props.channel;
  if (!channel || !canSubmit.value) return;
  const moved = promotion.picked.value;
  const idOf = (kind: Artefact["kind"]) => moved.find((artefact) => artefact.kind === kind)?.id;
  const bundleId = idOf("ota");
  const nativeId = idOf("native");
  point.mutate(
    {
      channelId: channel.id,
      input: {
        ...(bundleId ? { bundle_id: bundleId } : {}),
        ...(nativeId ? { native_id: nativeId } : {}),
        reason: reason.value.trim() || `Promoted from ${props.source?.name ?? "another channel"}`,
      },
    },
    {
      onSuccess: () => {
        toast.success(deliveredText(moved, channel));
        open.value = false;
      },
    },
  );
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <ChevronsUp class="size-4" />
          Promote to {{ props.channel?.name }}
        </DialogTitle>
        <DialogDescription>
          Points the channel at the files {{ props.source?.name }} serves. Nothing is built again.
        </DialogDescription>
      </DialogHeader>

      <template v-if="props.channel && props.source">
        <Alert v-if="!context.gate.value.ok" class="border-warning/40">
          <AlertDescription>{{ context.gate.value.reason }}</AlertDescription>
        </Alert>

        <div class="bg-surface divide-y rounded-lg border">
          <div class="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
            <span class="font-mono font-medium">{{ props.source.name }}</span>
            <EnvBadge :environment="props.source.environment" size="sm" />
            <ArrowRight class="text-muted-foreground size-3.5" />
            <span class="font-mono font-medium">{{ props.channel.name }}</span>
            <EnvBadge :environment="props.channel.environment" size="sm" />
            <span
              v-if="context.devices.value !== null"
              class="text-muted-foreground ml-auto flex items-center gap-1.5 text-xs"
            >
              <Smartphone class="size-3.5" />
              {{ formatCount(context.devices.value, true) }}
              {{ context.devices.value === 1 ? "device" : "devices" }}
            </span>
          </div>
          <PromotionMove
            v-for="artefact in promotion.available.value"
            :key="artefact.id"
            :artefact="artefact"
            :from="servedBy(artefact)"
            :preview="promotion.previews.value.get(artefact.kind) ?? null"
            :picked="promotion.picked.value.includes(artefact)"
            @update:picked="promotion.toggle(artefact.kind, $event)"
          />
          <p
            v-if="promotion.available.value.length === 0 && !context.pending.value"
            class="text-muted-foreground px-4 py-3 text-sm"
          >
            {{ props.channel.name }} already serves everything {{ props.source.name }} does.
          </p>
        </div>

        <DeliveryNotices
          :channel="props.channel"
          :artefacts="promotion.picked.value"
          :current-native="context.current.value.native"
          :phones="context.nativeMix.value"
        />

        <label class="block space-y-1.5 text-sm">
          <span class="text-muted-foreground">Note for the history (optional)</span>
          <Textarea
            v-model="reason"
            maxlength="500"
            rows="2"
            placeholder="Who tested it, ticket, incident…"
          />
        </label>

        <ConfirmPhrase
          v-if="needsTypedName && promotion.accepted.value"
          v-model="typed"
          :phrase="props.channel.name"
        />

        <ErrorNotice v-if="point.error.value" :error="point.error.value" />
      </template>

      <DialogFooter>
        <Button variant="outline" :disabled="point.isPending.value" @click="open = false"
          >Cancel</Button
        >
        <Button :disabled="!canSubmit" @click="submit">
          <Spinner v-if="point.isPending.value" />
          Promote to {{ props.channel?.name }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
