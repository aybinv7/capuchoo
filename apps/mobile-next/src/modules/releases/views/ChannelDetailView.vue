<template>
  <AppPage
    :title="view?.channel.name ?? t('channels.title')"
    :subtitle="app?.name"
    name="channel"
    back
    :heading="false"
  >
    <template v-if="view">
      <BrandPullToRefresh :refresh="refresh" :label="t('channels.refresh')" />
      <div class="flex flex-col gap-5 px-4 pt-2 pb-10">
        <header class="flex items-center gap-4" data-page-title>
          <M3Shape
            :shape="view.channel.paused ? 'square' : 'cookie9Sided'"
            class="size-16 shrink-0"
            :class="
              view.channel.paused
                ? 'bg-warning-container text-on-warning-container'
                : 'bg-live-container text-on-live-container'
            "
          >
            <i-ms-pause-rounded v-if="view.channel.paused" class="size-8" />
            <i-ms-alt-route-rounded v-else class="size-8" />
          </M3Shape>
          <div class="flex min-w-0 flex-col gap-1">
            <span class="mono type-headline-small truncate text-on-surface" dir="ltr">
              {{ view.channel.name }}
            </span>
            <span class="flex items-center gap-2">
              <EnvironmentTag :environment="view.channel.environment" />
              <span class="type-label-large text-on-surface-variant">
                {{ view.channel.paused ? t("channels.paused") : t("channels.live") }}
              </span>
            </span>
          </div>
        </header>

        <div v-if="canAct" class="flex flex-col gap-2">
          <PromoteActions
            :routes="detail.promotions.value"
            :variant="view.channel.paused ? 'tonal' : 'filled'"
            :disabled="busy"
            @promote="promoting = $event"
          />
          <div class="flex gap-2">
            <M3Button
              class="flex-1"
              :variant="view.channel.paused ? 'filled' : 'tonal'"
              :disabled="busy"
              @click="delivery.togglePause(view.channel)"
            >
              <template #icon>
                <i-ms-play-arrow-rounded v-if="view.channel.paused" />
                <i-ms-pause-rounded v-else />
              </template>
              {{ view.channel.paused ? t("delivery.resume.action") : t("delivery.pause.action") }}
            </M3Button>
            <M3Button
              class="flex-1"
              variant="outlined"
              :disabled="busy || !detail.previous.value"
              @click="rollback"
            >
              <template #icon><i-ms-undo-rounded /></template>
              {{ t("delivery.rollback.action") }}
            </M3Button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <StatTile
            :label="t('channels.devices')"
            :value="formatCount(view.channel.devices, locale)"
          />
          <StatTile
            :label="t('channels.active24h')"
            :value="formatCount(view.channel.active_24h, locale)"
          />
          <StatTile
            :label="t('channels.installs24h')"
            :value="formatCount(view.channel.installs_24h, locale)"
            :tone="view.channel.installs_24h > 0 ? 'success' : 'neutral'"
          />
          <StatTile
            :label="t('channels.failures24h')"
            :value="formatCount(view.channel.failures_24h, locale)"
            :tone="view.channel.failures_24h > 0 ? 'rec' : 'neutral'"
          />
        </div>
        <AdoptionMeter
          v-if="view.channel.devices > 0"
          :on-current="view.channel.on_current"
          :devices="view.channel.devices"
        />

        <section class="flex flex-col">
          <SectionHeader :title="t('channels.serving')" />
          <M3List v-if="view.native || view.bundle" :label="t('channels.serving')">
            <BuildRow
              v-if="view.native"
              kind="native"
              :version-name="view.native.version_name"
              :version-code="view.native.version_code"
              :flavour="view.native.flavour"
              :created-at="view.native.created_at"
              :size-bytes="view.native.size_bytes"
              :channels="[]"
              clickable
              @open="openBuild('native', view.native.id)"
            />
            <BuildRow
              v-if="view.bundle"
              kind="bundle"
              :version-name="view.bundle.version_name"
              :flavour="view.bundle.flavour"
              :created-at="view.bundle.created_at"
              :size-bytes="view.bundle.size_bytes"
              :channels="[]"
              clickable
              @open="openBuild('bundle', view.bundle.id)"
            />
          </M3List>
          <p v-else class="type-body-medium px-1 text-on-surface-variant">
            {{ t("channels.servesNothing") }}
          </p>
        </section>

        <section class="flex flex-col gap-2">
          <SectionHeader :title="t('channels.history.title')" />
          <div
            v-if="detail.historyError.value"
            class="type-body-medium flex items-center gap-2 rounded-md bg-rec-container px-3 py-2 text-on-rec-container"
            role="alert"
          >
            <i-ms-cloud-off-outline-rounded class="size-5 shrink-0" />
            {{ detail.historyError.value }}
          </div>
          <M3Timeline v-if="view.events.length > 0" :label="t('channels.history.title')">
            <HistoryRow
              v-for="(event, index) in view.events"
              :key="event.id"
              :event="event"
              :latest="index === 0"
            />
          </M3Timeline>
          <ListSkeleton
            v-else-if="detail.historyLoading.value"
            :label="t('channels.history.loading')"
            :rows="3"
          />
          <p v-else class="type-body-medium px-1 text-on-surface-variant">
            {{ t("channels.history.none") }}
          </p>
        </section>
      </div>
    </template>
    <DetailSkeleton v-else-if="detail.loading.value" :label="t('channels.loading')" />
    <EmptyState v-else :headline="t('channels.gone.headline')" :text="t('channels.gone.text')">
      <template #icon><i-ms-search-off-rounded class="size-10" /></template>
    </EmptyState>
    <template #fixed>
      <PromoteSheet v-model:route="promoting" />
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import ListSkeleton from "@/shared/components/skeleton/ListSkeleton.vue";
import DetailSkeleton from "@/shared/components/skeleton/DetailSkeleton.vue";
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import type { Router } from "framework7/types";
import EnvironmentTag from "@/shared/components/catalog/EnvironmentTag.vue";
import BuildRow from "@/shared/components/catalog/BuildRow.vue";
import StatTile from "@/shared/components/catalog/StatTile.vue";
import { formatCount } from "@/shared/utils/format/format";
import { appSync } from "@/shared/sync/appSync";
import AdoptionMeter from "../components/AdoptionMeter.vue";
import HistoryRow from "../components/HistoryRow.vue";
import PromoteActions from "../components/PromoteActions.vue";
import PromoteSheet from "../components/PromoteSheet.vue";
import { useChannelDetail } from "../composables/useChannelDetail";
import { useDelivery } from "../composables/useDelivery";
import type { PromotionRoute } from "../utils/promotion";

const props = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();

const { t, locale } = useI18n();
const snackbar = useSnackbar();
const delivery = useDelivery();
const detail = useChannelDetail(props.f7route.params.id ?? "");
const app = detail.app;
const view = detail.view;
const promoting = shallowRef<PromotionRoute | null>(null);

const busy = computed(() => delivery.busy.value !== null);
const canAct = computed(
  () =>
    !!view.value &&
    view.value.channel.kind === "release" &&
    delivery.blockFor(view.value.channel) === null,
);

async function refresh(): Promise<void> {
  const current = app.value;
  await Promise.all([
    detail.loadHistory(),
    current ? appSync.run(current.accountId, current.id).catch(() => undefined) : null,
  ]);
}

async function rollback(): Promise<void> {
  const served = view.value;
  if (!served) return;
  const target = await detail.previousArtefact();
  if (!target) {
    void snackbar.show({ message: t("delivery.rollback.unknown") });
    return;
  }
  if (await delivery.deliver(served, target, true)) void detail.loadHistory();
}

function openBuild(kind: "native" | "bundle", id: string) {
  props.f7router.navigate(`/builds/${kind}/${id}/`);
}
</script>
