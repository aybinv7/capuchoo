<template>
  <AppPage :title="t('errors.detailTitle')" name="error-detail" back>
    <template v-if="detail.canResolve.value && issue" #actions>
      <M3IconButton
        :label="issue.status === 'resolved' ? t('errors.reopen') : t('errors.resolve')"
        :disabled="detail.busy.value"
        @click="detail.toggleResolved"
      >
        <i-ms-undo-rounded v-if="issue.status === 'resolved'" />
        <i-ms-done-rounded v-else />
      </M3IconButton>
    </template>

    <DetailSkeleton v-if="!detail.loaded.value" :label="t('errors.loading')" />
    <EmptyState
      v-else-if="!issue"
      shape="square"
      :headline="t('errors.gone.headline')"
      :text="t('errors.gone.text')"
    >
      <template #icon><i-ms-search-off-rounded class="size-10" /></template>
    </EmptyState>
    <div v-else class="flex flex-col gap-2 pb-24">
      <M3Card variant="filled" class="bevel mx-4 flex flex-col gap-3 p-4">
        <span class="type-label-medium" :class="statusTone">{{
          t(`errors.status.${issue.status}`)
        }}</span>
        <p class="mono type-body-large m-0 break-words text-on-surface" dir="ltr">
          {{ issue.message || t("errors.noMessage") }}
        </p>
        <p
          v-if="issue.frame"
          class="mono type-body-small m-0 break-all text-on-surface-variant"
          dir="ltr"
        >
          {{ issue.frame }}
        </p>
      </M3Card>

      <div class="grid grid-cols-3 gap-2 px-4">
        <StatTile :label="t('errors.occurrences')" :value="count(issue.occurrences)" tone="rec" />
        <StatTile :label="t('errors.sessions')" :value="count(issue.sessions)" />
        <StatTile :label="t('errors.devices')" :value="count(issue.devices)" />
      </div>

      <M3List variant="segmented" inset>
        <M3ListItem
          :headline="t('errors.firstSeen')"
          :supporting="seen(issue.first_seen, issue.first_version)"
        >
          <template #leading><i-ms-flag-outline-rounded /></template>
        </M3ListItem>
        <M3ListItem
          :headline="t('errors.lastSeen')"
          :supporting="seen(issue.last_seen, issue.last_version)"
        >
          <template #leading><i-ms-schedule-outline-rounded /></template>
        </M3ListItem>
      </M3List>

      <SectionHeader :title="t('errors.where')" />
      <M3List v-if="detail.sessions.value.length > 0" variant="segmented" inset>
        <IssueSessionRow
          v-for="session in detail.sessions.value"
          :key="session.session_id"
          :session="session"
          @open="
            f7router.navigate(
              `/sessions/${session.session_id}/?at=${replayFrom(session.offset_ms)}`,
            )
          "
        />
      </M3List>
      <ListSkeleton
        v-else-if="detail.loadingSessions.value"
        :label="t('errors.loading')"
        :rows="3"
      />
      <div v-else-if="detail.sessionsError.value" class="flex flex-col items-start gap-2 px-6">
        <p class="type-body-medium m-0 text-on-surface-variant">{{ detail.sessionsError.value }}</p>
        <M3Button variant="tonal" @click="detail.reload">{{ t("errors.retry") }}</M3Button>
      </div>
      <p v-else class="type-body-medium m-0 px-6 text-on-surface-variant">
        {{ t("errors.noSessions") }}
      </p>
    </div>
  </AppPage>
</template>

<script setup lang="ts">
import ListSkeleton from "@/shared/components/skeleton/ListSkeleton.vue";
import DetailSkeleton from "@/shared/components/skeleton/DetailSkeleton.vue";
import type { Router } from "framework7/types";
import StatTile from "@/shared/components/catalog/StatTile.vue";
import { formatCount, formatRelative } from "@/shared/utils/format/format";
import IssueSessionRow from "../components/IssueSessionRow.vue";
import { useIssueDetail } from "../composables/useIssueDetail";

const LEAD_IN_MS = 3000;

const { f7route, f7router } = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t, locale } = useI18n();
const detail = useIssueDetail(String(f7route.params.id ?? ""));
const issue = detail.issue;

const statusTone = computed(() =>
  issue.value?.status === "resolved" ? "text-on-surface-variant" : "text-rec",
);

function count(value: number): string {
  return formatCount(value, locale.value);
}

function seen(at: string, version: string | null): string {
  const when = formatRelative(at, locale.value);
  return version ? `${when} · v${version}` : when;
}

function replayFrom(offsetMs: number): number {
  return Math.max(0, offsetMs - LEAD_IN_MS);
}
</script>
