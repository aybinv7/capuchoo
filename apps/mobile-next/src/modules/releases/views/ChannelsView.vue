<template>
  <AppPage :title="t('tabs.channels')" :subtitle="app?.name" name="channels">
    <NoAppState v-if="!app" :text="t('channels.empty')" />
    <template v-else>
      <BrandPullToRefresh :refresh="refresh" :label="t('channels.refresh')" />
      <div v-if="groups.length > 0" class="flex flex-col gap-2 pb-24">
        <template v-for="group in groups" :key="group.key">
          <SectionHeader :title="t(`channels.groups.${group.key}`)" />
          <div class="flex flex-col gap-3 px-4">
            <ChannelCard
              v-for="channel in group.channels"
              :key="channel.id"
              :channel="channel"
              :native-version="versions.natives.get(channel.current_native_id ?? '') ?? null"
              :bundle-version="versions.bundles.get(channel.current_bundle_id ?? '') ?? null"
              @open="openChannel(channel.id)"
            />
          </div>
        </template>
      </div>
      <ListSkeleton
        v-else-if="releases.syncing.value || !releases.loaded.value"
        :label="t('channels.loading')"
      />
      <EmptyState
        v-else
        shape="cookie6Sided"
        :headline="t('channels.none.headline')"
        :text="t('channels.none.text')"
      >
        <template #icon><i-ms-alt-route-rounded class="size-10" /></template>
      </EmptyState>
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import ListSkeleton from "@/shared/components/skeleton/ListSkeleton.vue";
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import type { Router } from "framework7/types";
import type { Channel } from "@/domains/catalog/catalog.repository";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import ChannelCard from "../components/ChannelCard.vue";
import { flavourKey, type FlavourKey } from "../composables/useFlavours";
import { useReleaseCatalog } from "../composables/useReleaseCatalog";

const props = defineProps<{ f7router: Router.Router }>();

const { t } = useI18n();
const snackbar = useSnackbar();
const failure = useApiFailure();
const releases = useReleaseCatalog();
const app = releases.app;

const ORDER: readonly FlavourKey[] = ["prod", "staging", "dev", "none"];

/** Prod first here, unlike builds: on the channels page the question is what is live. */
const groups = computed(() => {
  const byKey = new Map<FlavourKey, Channel[]>();
  for (const channel of releases.catalog.value.channels) {
    const key = flavourKey(channel.environment);
    const group = byKey.get(key);
    if (group) group.push(channel);
    else byKey.set(key, [channel]);
  }
  return ORDER.filter((key) => byKey.has(key)).map((key) => ({ key, channels: byKey.get(key)! }));
});

const versions = computed(() => ({
  natives: new Map(
    releases.catalog.value.natives.map((row) => [
      row.id,
      `${row.version_name} (${row.version_code})`,
    ]),
  ),
  bundles: new Map(releases.catalog.value.bundles.map((row) => [row.id, row.version_name])),
}));

async function refresh(): Promise<void> {
  try {
    await releases.refresh();
  } catch (error) {
    void snackbar.show({ message: failure.describe(error) });
  }
}

function openChannel(id: string) {
  props.f7router.navigate(`/channels/${id}/`);
}
</script>
