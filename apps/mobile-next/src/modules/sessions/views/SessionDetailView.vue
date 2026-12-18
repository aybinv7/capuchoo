<template>
  <AppPage :title="title" :subtitle="subtitle" name="session-detail" back>
    <template v-if="session?.device_uuid" #actions>
      <M3IconButton :label="t('live.watch')" @click="openDevice('live')">
        <i-ms-sensors-rounded :class="session.live ? 'text-live' : ''" />
      </M3IconButton>
      <M3IconButton
        v-if="access.allows('tester')"
        :label="t('live.assist')"
        @click="openDevice('assist')"
      >
        <i-ms-support-agent-rounded />
      </M3IconButton>
    </template>
    <ReplayStage
      ref="stageView"
      :state="player.state.value"
      :phase="playback.phase.value"
      :viewport="player.viewport.value"
      :scale="player.scale.value"
      :has-screen="playback.hasScreen.value"
      :loaded="playback.loaded.value"
      :total="playback.total.value"
    />
    <PlaybackBar
      class="pt-2"
      :time="player.time.value"
      :duration="playback.duration.value"
      :playing="player.playing.value"
      :speed="player.speed.value"
      :skip-inactive="player.skipInactive.value"
      @play="player.play"
      @pause="player.pause"
      @seek="player.seek"
      @speed="player.setSpeed"
      @skip="player.setSkipInactive"
    />

    <div class="flex flex-col gap-2 pb-24">
      <p
        v-if="playback.phase.value === 'failed' && playback.error.value"
        class="type-body-small m-0 px-6 pt-2 text-rec"
        role="alert"
      >
        {{ playback.loaded.value > 0 ? t("replay.partial") : playback.error.value }}
      </p>

      <M3Card v-if="session?.note" variant="filled" class="bevel mx-4 mt-2 flex flex-col gap-1 p-4">
        <span class="type-label-medium text-on-surface-variant">{{ t("replay.note") }}</span>
        <p class="type-body-large m-0 text-on-surface">{{ session.note }}</p>
      </M3Card>

      <SectionHeader :title="t('replay.activity')" />
      <ActivityList
        :items="activity.items.value"
        :current="activity.current.value"
        @seek="(at: number) => player.seek(Math.max(0, at - LEAD_IN_MS))"
      />

      <template v-if="session">
        <SectionHeader :title="t('replay.facts')" />
        <M3List variant="segmented" inset>
          <M3ListItem :headline="t('replay.device')" :supporting="session.device_id">
            <template #leading><i-ms-phone-android-outline-rounded /></template>
          </M3ListItem>
          <M3ListItem
            :headline="t('replay.build')"
            :supporting="
              [session.version_name ? `v${session.version_name}` : null, session.channel]
                .filter(Boolean)
                .join(' · ')
            "
          >
            <template #leading><i-ms-deployed-code-outline-rounded /></template>
          </M3ListItem>
          <M3ListItem :headline="t('replay.recorded')" :supporting="recorded">
            <template #leading><i-ms-schedule-outline-rounded /></template>
          </M3ListItem>
        </M3List>
      </template>
    </div>
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import { useAccess } from "@/shared/access/useAccess";
import { formatBytes, formatRelative } from "@/shared/utils/format/format";
import ActivityList from "../components/ActivityList.vue";
import PlaybackBar from "../components/PlaybackBar.vue";
import ReplayStage from "../components/ReplayStage.vue";
import { useSessionActivity } from "../composables/useSessionActivity";
import { useSessionPlayback } from "../composables/useSessionPlayback";

const LEAD_IN_MS = 1500;

const { f7route, f7router } = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t, locale } = useI18n();
const access = useAccess();

const stageView = useTemplateRef<InstanceType<typeof ReplayStage>>("stageView");
const at = Number(f7route.query.at);
const playback = useSessionPlayback({
  recordingId: String(f7route.params.id ?? ""),
  startAt: Number.isFinite(at) && at >= 0 ? at : null,
  root: computed(() => stageView.value?.root ?? null),
  stage: computed(() => stageView.value?.stage ?? null),
});
const player = playback.player;
const activity = useSessionActivity(playback.lanes, playback.origin, player.time);

const session = computed(() => playback.detail.value?.session ?? null);
const title = computed(() => {
  const device = session.value?.device as { model?: unknown } | null | undefined;
  return typeof device?.model === "string" && device.model ? device.model : t("replay.title");
});
const subtitle = computed(() =>
  session.value?.version_name ? `v${session.value.version_name}` : undefined,
);
const recorded = computed(() =>
  session.value
    ? `${formatRelative(session.value.started_at, locale.value)} · ${formatBytes(session.value.size_bytes, locale.value)}`
    : "",
);

function openDevice(kind: "live" | "assist"): void {
  const current = session.value;
  if (!current?.device_uuid) return;
  const query = new URLSearchParams({ session: current.id, name: title.value });
  f7router.navigate(`/${kind}/${encodeURIComponent(current.device_uuid)}/?${query.toString()}`);
}
</script>
