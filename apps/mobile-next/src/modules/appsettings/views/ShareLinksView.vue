<template>
  <AppPage :title="t('share.links.title')" :subtitle="app?.name" name="app-share-links" back>
    <BrandPullToRefresh
      v-if="links.allowed.value"
      :refresh="links.refresh"
      :label="t('share.links.refresh')"
    />
    <div class="flex flex-col gap-4 pb-32">
      <p
        v-if="!links.allowed.value"
        class="type-body-medium mx-4 my-0 flex items-start gap-3 rounded-lg bg-surface-container px-4 py-3 text-on-surface-variant"
        role="note"
      >
        <i-ms-lock-outline-rounded class="mt-0.5 size-5 shrink-0" />
        <span>{{ t("share.links.readOnly") }}</span>
      </p>
      <template v-else>
        <p v-if="links.error.value" class="type-body-small m-0 px-6 text-rec" role="status">
          {{ links.error.value }}
        </p>
        <M3List
          v-if="links.links.value.length > 0"
          variant="segmented"
          inset
          :label="t('share.links.title')"
        >
          <ShareLinkRow
            v-for="link in links.links.value"
            :key="link.id"
            :link="link"
            :busy="links.turningOff.value === link.id"
            @manage="links.manage(link)"
          />
        </M3List>
        <ListSkeleton
          v-else-if="links.loading.value || !links.loaded.value"
          :label="t('share.links.loading')"
          :rows="3"
        />
        <EmptyState
          v-else-if="!links.error.value"
          shape="cookie6Sided"
          :headline="t('share.links.empty.headline')"
          :text="t('share.links.empty.text')"
        >
          <template #icon><i-ms-link-rounded class="size-10" /></template>
        </EmptyState>
      </template>
    </div>

    <template #fab="{ extended }">
      <M3Fab :label="t('share.links.new')" :extended="extended" @click="links.share">
        <i-ms-share-outline-rounded />
      </M3Fab>
    </template>
  </AppPage>
</template>

<script setup lang="ts">
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import EmptyState from "@/shared/components/layout/EmptyState.vue";
import ListSkeleton from "@/shared/components/skeleton/ListSkeleton.vue";
import ShareLinkRow from "../components/ShareLinkRow.vue";
import { useAppShareLinks } from "../composables/useAppShareLinks";

/** Every link that still lets someone outside download this app, and the way to take one back. */
const { t } = useI18n();
const links = useAppShareLinks();
const app = links.app;
</script>
