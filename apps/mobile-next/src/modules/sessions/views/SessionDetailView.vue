<template>
  <AppPage title="" name="session-detail" back>
    <template #actions>
      <template v-if="session?.device_uuid">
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
      <M3IconButton
        v-if="session"
        :label="session.note ? t('replay.factsWithNote') : t('replay.facts')"
        @click="infoOpen = true"
      >
        <M3Badge :hidden="!session.note">
          <i-ms-info-outline-rounded />
        </M3Badge>
      </M3IconButton>
    </template>

    <div class="replay-layout flex min-h-0 flex-1 flex-col gap-1">
      <ReplayStage
        ref="stageView"
        class="min-h-0 flex-1"
        :state="player.state.value"
        :phase="playback.phase.value"
        :viewport="player.viewport.value"
        :scale="player.scale.value"
        :has-screen="playback.hasScreen.value"
        :loaded="playback.loaded.value"
        :total="playback.total.value"
      />
      <PlaybackBar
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
      <p
        v-if="playback.phase.value === 'failed' && playback.error.value"
        class="type-body-small m-0 px-6 text-rec"
        role="alert"
      >
        {{ playback.loaded.value > 0 ? t("replay.partial") : playback.error.value }}
      </p>
      <StepRail
        class="shrink-0"
        :items="activity.items.value"
        :current="activity.current.value"
        :playing="player.playing.value"
        @seek="(at: number) => player.seek(Math.max(0, at - LEAD_IN_MS))"
        @open="(item: ActivityItem) => (opened = item)"
      />
    </div>

    <ActivitySheet
      :item="opened"
      :version="session?.version_name ?? ''"
      :symbolicate="sourceMaps.symbolicate"
      @close="opened = null"
      @play="playFrom"
    />
    <SessionInfoSheet
      v-if="session"
      v-model:open="infoOpen"
      :title="title"
      :session="session"
      :recorded="recorded"
    />
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import { useAccess } from "@/shared/access/useAccess";
import { credentialsOf } from "@/shared/session/useSession";
import { formatBytes, formatRelative } from "@/shared/utils/format/format";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import ActivitySheet from "../components/ActivitySheet.vue";
import PlaybackBar from "../components/PlaybackBar.vue";
import ReplayStage from "../components/ReplayStage.vue";
import SessionInfoSheet from "../components/SessionInfoSheet.vue";
import StepRail from "../components/StepRail.vue";
import { useSessionActivity, type ActivityItem } from "../composables/useSessionActivity";
import { useSessionPlayback } from "../composables/useSessionPlayback";
import { useSourceMaps } from "../composables/useSourceMaps";

const LEAD_IN_MS = 1500;

const { f7route, f7router } = defineProps<{ f7route: Router.Route; f7router: Router.Router }>();
const { t, locale } = useI18n();
const access = useAccess();
const { app } = useWorkspace();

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
const opened = shallowRef<ActivityItem | null>(null);
const infoOpen = ref(false);

const sourceMaps = useSourceMaps(
  computed(() => {
    const current = session.value;
    const workspace = app.value;
    const credentials = workspace ? credentialsOf(workspace.accountId) : null;
    if (!current?.version_name || !workspace || !credentials) return null;
    return { credentials, appId: workspace.id, version: current.version_name };
  }),
);

const title = computed(() => {
  const device = session.value?.device as { model?: unknown } | null | undefined;
  return typeof device?.model === "string" && device.model ? device.model : t("replay.title");
});
const recorded = computed(() =>
  session.value
    ? `${formatRelative(session.value.started_at, locale.value)} · ${formatBytes(session.value.size_bytes, locale.value)}`
    : "",
);

function playFrom(ms: number): void {
  player.seek(Math.max(0, ms - LEAD_IN_MS));
  player.play();
}

function openDevice(kind: "live" | "assist"): void {
  const current = session.value;
  if (!current?.device_uuid) return;
  const query = new URLSearchParams({ session: current.id, name: title.value });
  f7router.navigate(`/${kind}/${encodeURIComponent(current.device_uuid)}/?${query.toString()}`);
}
</script>

<style scoped>
:global(.app-page:has(.replay-layout) > .page-content) {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding-bottom: calc(var(--app-bottom-inset) + 8px);
}
</style>
