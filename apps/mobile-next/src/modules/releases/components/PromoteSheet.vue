<template>
  <M3BottomSheet
    :open="promoting !== null"
    :label="title"
    :dismissible="!promotion.busy.value"
    @update:open="!$event && close()"
  >
    <template #header>
      <div class="flex flex-col gap-1 px-6 pb-2">
        <h2 class="type-title-large m-0 break-words text-on-surface">{{ title }}</h2>
        <p class="type-body-medium m-0 text-on-surface-variant">{{ t("promote.about") }}</p>
      </div>
    </template>

    <div
      v-if="route"
      class="flex flex-col gap-4 px-6 pt-1"
      :inert="promotion.busy.value || undefined"
    >
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <template v-for="(end, index) in ends" :key="end.id">
          <i-ms-arrow-right-alt-rounded
            v-if="index > 0"
            class="size-5 shrink-0 text-on-surface-variant rtl:-scale-x-100"
            role="img"
            :aria-label="t('promote.becomes')"
          />
          <EnvironmentTag :environment="end.environment" />
          <span class="mono type-body-large truncate text-on-surface" dir="ltr">{{
            end.name
          }}</span>
        </template>
      </div>

      <ul
        class="m-0 flex list-none flex-col divide-y divide-outline-variant overflow-hidden rounded-lg bg-surface-container p-0"
        :aria-label="t('promote.moves')"
      >
        <PromotionMove
          v-for="move in promotion.moves.value"
          :key="move.artefact.kind"
          v-bind="move"
          :optional="promotion.moves.value.length > 1"
          @pick="promotion.pick(move.artefact.kind, $event)"
        />
      </ul>

      <div class="type-body-medium flex flex-col gap-1 text-on-surface-variant">
        <p class="m-0 text-on-surface">
          {{
            t(
              "promote.devices",
              { count: formatCount(devices, locale), channel: route.target.channel.name },
              devices,
            )
          }}
        </p>
        <p v-for="note in promotion.reach.value" :key="note" class="m-0">{{ note }}</p>
      </div>

      <RefusalNote v-if="promotion.accessRefusal.value" :message="promotion.accessRefusal.value" />
      <PhraseField
        v-if="promotion.phrase.value !== null"
        v-model="promotion.typed.value"
        :phrase="promotion.phrase.value"
      />
      <RefusalNote v-if="promotion.problem.value" :message="promotion.problem.value" />
    </div>

    <template v-if="route" #footer>
      <M3Button size="m" class="w-full" :disabled="!promotion.ready.value" @click="promote">
        <M3LoadingIndicator v-if="promotion.busy.value" :label="t('promote.busy')" class="size-6" />
        <span v-else class="truncate">{{ title }}</span>
      </M3Button>
    </template>
  </M3BottomSheet>
</template>

<script setup lang="ts">
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import PhraseField from "@/shared/components/confirm/PhraseField.vue";
import RefusalNote from "@/shared/components/confirm/RefusalNote.vue";
import { formatCount } from "@/shared/utils/format/format";
import { usePromotion } from "../composables/usePromotion";
import type { PromotionRoute } from "../utils/promotion";
import PromotionMove from "./PromotionMove.vue";

/**
 * Moving a release on to the next channel: from where to where, what each channel serves before
 * and after, how many phones follow it, and - for production - its name typed out. Null closes the
 * sheet.
 */
const promoting = defineModel<PromotionRoute | null>("route", { required: true });
const { t, locale } = useI18n();
const snackbar = useSnackbar();

const promotion = usePromotion();
const route = promotion.route;

watch(promoting, (next) => next && promotion.start(next));

const title = computed(() =>
  route.value ? t("promote.to", { channel: route.value.target.channel.name }) : "",
);
const ends = computed(() =>
  route.value ? [route.value.source.channel, route.value.target.channel] : [],
);
const devices = computed(() => route.value?.target.channel.devices ?? 0);

function close() {
  promoting.value = null;
}

async function promote() {
  const done = await promotion.submit();
  if (!done) return;
  close();
  void snackbar.show({ message: done });
}
</script>
