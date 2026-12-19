<template>
  <AppPage :title="t('inbox.title')" name="inbox" back>
    <template #actions>
      <M3IconButton
        v-if="inbox.unread.value > 0"
        :label="t('inbox.markAllRead')"
        @click="inbox.markAllRead"
      >
        <i-ms-done-all-rounded />
      </M3IconButton>
      <M3IconButton
        :label="t('inbox.preferences.title')"
        @click="f7router.navigate('/inbox/preferences/')"
      >
        <i-ms-tune-rounded />
      </M3IconButton>
    </template>

    <BrandPullToRefresh :refresh="inbox.refresh" :label="t('inbox.refresh')" />
    <PushBanner :permission="inbox.push.value" @enable="inbox.enablePush" />

    <div v-if="inbox.days.value.length > 0" class="flex flex-col pb-10">
      <template v-for="day in inbox.days.value" :key="day.key">
        <SectionHeader :title="dayLabel(day)" />
        <M3List variant="segmented" inset>
          <InboxRow
            v-for="item in day.items"
            :key="item.entry.id"
            :item="item"
            v-bind="text(item)"
            @open="open(item)"
          />
        </M3List>
      </template>
    </div>
    <ListSkeleton
      v-else-if="inbox.loading.value || inbox.syncing.value"
      :label="t('inbox.loading')"
    />
    <EmptyState
      v-else
      shape="softBurst"
      :headline="t('inbox.empty.headline')"
      :text="t('inbox.empty.text')"
    >
      <template #icon><i-ms-inbox-outline-rounded class="size-10" /></template>
    </EmptyState>
  </AppPage>
</template>

<script setup lang="ts">
import ListSkeleton from "@/shared/components/skeleton/ListSkeleton.vue";
import BrandPullToRefresh from "@/shared/components/brand/BrandPullToRefresh.vue";
import type { Router } from "framework7/types";
import InboxRow from "../components/InboxRow.vue";
import PushBanner from "../components/PushBanner.vue";
import { useInbox, type InboxDay, type InboxItem } from "../composables/useInbox";
import { useNotificationText } from "../composables/useNotificationText";

const { f7router } = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t, locale } = useI18n();
const inbox = useInbox();
const text = useNotificationText();
const snackbar = useSnackbar();

function dayLabel(day: InboxDay): string {
  const first = day.items[0];
  if (!first) return "";
  const date = new Date(first.entry.created_at);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return t("inbox.today");
  if (date.toDateString() === yesterday.toDateString()) return t("inbox.yesterday");
  return new Intl.DateTimeFormat(locale.value, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

async function open(item: InboxItem): Promise<void> {
  const went = await inbox.openItem(item);
  if (!went) void snackbar.show({ message: t("inbox.gone") });
}
</script>
