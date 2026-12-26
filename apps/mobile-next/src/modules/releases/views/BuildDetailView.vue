<template>
  <AppPage :title="title" :subtitle="app?.name" name="build" back :heading="false">
    <template v-if="artefact?.kind === 'native'" #actions>
      <M3IconButton :label="t('share.title')" @click="share">
        <i-ms-share-outline-rounded />
      </M3IconButton>
    </template>
    <div v-if="artefact" class="flex flex-col gap-6 px-4 pt-2 pb-28">
      <BuildHero
        :kind="artefact.kind"
        :version-name="artefact.row.version_name"
        :version-code="artefact.kind === 'native' ? artefact.row.version_code : null"
        :flavour="artefact.row.flavour"
        :serving="detail.serving.value"
        :required="artefact.row.required === 1"
      />

      <section
        v-if="download.supported.value"
        class="bevel flex flex-col gap-3 rounded-lg bg-surface-container-low p-4"
      >
        <span class="type-title-small text-on-surface">{{ t("downloads.onThisPhone") }}</span>
        <DownloadAction
          v-if="deviceReady"
          :state="download.state.value"
          :size="formatBytes(artefact.row.size_bytes, locale)"
          :busy="controls.busy.value !== null"
          @download="download.request.value && controls.download(download.request.value)"
          @cancel="download.key.value && controls.cancel(download.key.value)"
          @install="download.key.value && controls.install(download.key.value)"
          @uninstall="controls.uninstall(download.packageName.value)"
          @open="controls.open(download.packageName.value)"
          @remove="download.key.value && controls.remove(download.key.value, version)"
        />
        <p v-else class="type-body-small text-on-surface-variant">{{ t("downloads.empty.web") }}</p>
      </section>

      <p
        v-if="artefact.kind === 'native' && !artefact.row.signed"
        class="type-body-medium m-0 flex items-start gap-3 rounded-lg bg-warning-container px-4 py-3 text-on-warning-container"
        role="note"
      >
        <i-ms-gpp-maybe-outline-rounded class="mt-0.5 size-5 shrink-0" />
        {{ t("builds.unsignedNote") }}
      </p>

      <section v-if="artefact.row.release_notes" class="flex flex-col gap-2">
        <SectionHeader :title="t('builds.notes')" />
        <p
          class="type-body-medium bevel m-0 rounded-lg bg-surface-container-low p-4 whitespace-pre-line text-on-surface"
        >
          {{ artefact.row.release_notes }}
        </p>
      </section>

      <section class="flex flex-col gap-2">
        <SectionHeader :title="t('builds.servedBy')" />
        <ServingChannels
          :channels="detail.servedBy.value"
          :label="t('builds.servedBy')"
          :empty="t('builds.servedByNone')"
          @open="props.f7router.navigate(`/channels/${$event}/`)"
        />
        <PromoteActions
          v-if="access.allows('developer')"
          :routes="detail.promotions.value"
          :disabled="!!delivery.busy.value"
          @promote="promoting = $event"
        />
      </section>

      <section class="flex flex-col gap-2">
        <SectionHeader :title="t('builds.details')" />
        <BuildFacts :artefact="artefact" @copy="copy" />
      </section>
    </div>
    <DetailSkeleton v-else-if="detail.loading.value" :label="t('builds.loading')" />
    <EmptyState v-else :headline="t('builds.gone.headline')" :text="t('builds.gone.text')">
      <template #icon><i-ms-search-off-rounded class="size-10" /></template>
    </EmptyState>

    <template v-if="artefact && access.allows('developer')" #fab="{ extended }">
      <M3Fab
        :label="t('delivery.deliverTo')"
        :extended="extended"
        :disabled="!!delivery.busy.value"
        @click="sheetOpen = true"
      >
        <i-ms-send-rounded class="rtl:-scale-x-100" />
      </M3Fab>
    </template>
    <template #fixed>
      <DeliverSheet
        v-if="artefact"
        v-model:open="sheetOpen"
        :version="version"
        :options="options"
        @choose="deliverTo"
      />
      <PromoteSheet v-model:route="promoting" />
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import DetailSkeleton from "@/shared/components/skeleton/DetailSkeleton.vue";
import type { Router } from "framework7/types";
import type { ServedChannel } from "@/domains/catalog/catalog.repository";
import { useAccess } from "@/shared/access/useAccess";
import DownloadAction from "@/shared/components/downloads/DownloadAction.vue";
import { useDownloadControls } from "@/shared/downloads/useDownloadControls";
import { deviceAvailable } from "@/shared/native/device";
import { useCopy } from "@/shared/composables/clipboard/useCopy";
import { appShare } from "@/shared/sharing/appShare";
import { formatBytes } from "@/shared/utils/format/format";
import BuildFacts from "../components/BuildFacts.vue";
import BuildHero from "../components/BuildHero.vue";
import DeliverSheet, { type DeliverOption } from "../components/DeliverSheet.vue";
import { isBuildKind, useBuildDetail } from "../composables/useBuildDetail";
import { useBuildDownload } from "../composables/useBuildDownload";
import { useDelivery } from "../composables/useDelivery";
import PromoteActions from "../components/PromoteActions.vue";
import PromoteSheet from "../components/PromoteSheet.vue";
import ServingChannels from "../components/ServingChannels.vue";
import { artefactLabel } from "../utils/artefact";
import type { PromotionRoute } from "../utils/promotion";

const props = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();

const { t, locale } = useI18n();
const access = useAccess();
const delivery = useDelivery();
const kind = isBuildKind(props.f7route.params.kind) ? props.f7route.params.kind : "native";
const detail = useBuildDetail(kind, props.f7route.params.id ?? "");
const app = detail.app;
const artefact = detail.artefact;
const sheetOpen = ref(false);
const promoting = shallowRef<PromotionRoute | null>(null);
const download = useBuildDownload(artefact);
const controls = useDownloadControls();
const deviceReady = deviceAvailable();
const { copy } = useCopy();

const version = computed(() => (artefact.value ? artefactLabel(artefact.value) : ""));
const title = computed(() => version.value || t("builds.title"));

const options = computed<DeliverOption[]>(() => {
  const current = artefact.value;
  if (!current) return [];
  return detail.channels.value
    .filter(({ channel }) => channel.kind === "release")
    .map((served) => ({ served, block: delivery.blockForArtefact(served, current) }))
    .sort((a, b) => Number(a.block !== null) - Number(b.block !== null));
});

function share() {
  const current = artefact.value;
  if (current && app.value)
    appShare.open({
      accountId: current.row.account_id,
      appId: current.row.app_id,
      nativeId: current.row.id,
    });
}

function deliverTo(served: ServedChannel) {
  const current = artefact.value;
  if (current) void delivery.deliver(served, current);
}
</script>
