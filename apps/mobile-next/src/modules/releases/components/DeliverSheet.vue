<template>
  <M3BottomSheet
    v-model:open="open"
    :title="t('delivery.sheet.title')"
    :label="t('delivery.sheet.title')"
  >
    <template #header>
      <div class="flex flex-col gap-1 px-6 pb-2">
        <span class="type-title-large text-on-surface">{{ t("delivery.sheet.title") }}</span>
        <span class="mono type-body-medium text-on-surface-variant" dir="ltr">{{
          props.version
        }}</span>
      </div>
    </template>
    <M3List v-if="props.options.length > 0" class="pb-4" :label="t('delivery.sheet.title')">
      <M3ListItem
        v-for="option in props.options"
        :key="option.served.channel.id"
        :headline="option.served.channel.name"
        :clickable="option.block === null"
        :disabled="option.block !== null"
        @click="choose(option)"
      >
        <template #leading>
          <M3Shape
            shape="cookie6Sided"
            class="size-10"
            :class="
              option.block === null
                ? 'bg-surface-container-highest text-on-surface'
                : 'bg-surface-container text-on-surface-variant opacity-60'
            "
          >
            <i-ms-alt-route-rounded class="size-5" />
          </M3Shape>
        </template>
        <template #supporting>{{ describe(option) }}</template>
        <template #trailing>
          <EnvironmentTag :environment="option.served.channel.environment" />
        </template>
      </M3ListItem>
    </M3List>
    <p v-else class="type-body-medium px-6 pb-6 text-on-surface-variant">
      {{ t("delivery.sheet.none") }}
    </p>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import type { ServedChannel } from "@/domains/catalog/catalog.repository";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import type { DeliveryBlock } from "../composables/useDelivery";

export interface DeliverOption {
  served: ServedChannel;
  block: DeliveryBlock | null;
}

/**
 * Where a build can go. Every channel is listed, the ones it cannot go to dimmed with the reason -
 * a channel that silently vanished from the list would read as a missing channel, not a rule.
 */
const props = defineProps<{ version: string; options: readonly DeliverOption[] }>();
const emit = defineEmits<{ choose: [served: ServedChannel] }>();
const open = defineModel<boolean>("open", { required: true });
const { t } = useI18n();

function describe({ served, block }: DeliverOption): string {
  if (block) return t(`delivery.sheet.blocked.${block}`);
  return t(served.channel.paused ? "delivery.sheet.paused" : "delivery.sheet.ready");
}

function choose(option: DeliverOption) {
  if (option.block !== null) return;
  open.value = false;
  emit("choose", option.served);
}
</script>
