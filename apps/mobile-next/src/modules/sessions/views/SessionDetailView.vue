<template>
  <AppPage title="" name="session-detail" back immersive>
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
      >
        <ReplayControls
          :fullscreen="fullscreen"
          @back="f7router.back()"
          @fullscreen="(on: boolean) => (fullscreen = on)"
        >
          <template #actions>
            <M3IconButton v-if="session" :label="t('replay.share.session')" @click="shareSession">
              <i-ms-share-outline-rounded />
            </M3IconButton>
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
        </ReplayControls>
      </ReplayStage>
      <SessionIdentity
        v-if="session && !fullscreen"
        class="shrink-0"
        :person="person"
        :phone="title"
        @open="infoOpen = true"
      />
      <PlaybackBar
        :time="scrubber.time.value"
        :duration="playback.duration.value"
        :playing="player.playing.value"
        :speed="player.speed.value"
        :skip-inactive="player.skipInactive.value"
        :marks="marks"
        @play="player.play"
        @pause="player.pause"
        @seek="scrubber.move"
        @scrub-start="scrubber.begin"
        @scrub-end="scrubber.end"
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
      <ReplayLenses
        v-show="!fullscreen"
        v-model:lens="lenses.lens.value"
        class="shrink-0"
        :items="lenses.items.value"
        :current="lenses.current.value"
        :counts="lenses.counts.value"
        :playing="player.playing.value"
        @open="(item: ActivityItem) => (opened = item)"
      />
    </div>

    <ActivitySheet
      :item="opened"
      :version="session?.version_name ?? ''"
      :symbolicate="sourceMaps.symbolicate"
      :link="linkAt"
      @close="opened = null"
      @play="playFrom"
    />
    <SessionInfoSheet
      v-if="session"
      v-model:open="infoOpen"
      :title="title"
      :session="session"
      :owner="owner"
      :attributes="attributes"
      :can-assist="access.allows('tester')"
      @share="shareSession"
      @device="openDevice"
    />
  </AppPage>
</template>

<script setup lang="ts">
import type { Router } from "framework7/types";
import { useAccess } from "@/shared/access/useAccess";
import { credentialsOf } from "@/shared/session/useSession";
import { ownedDeviceLabel } from "@/shared/utils/device/deviceOwner";
import { recordedDeviceLabel } from "@/shared/utils/device/recordedDevice";
import { formatBytes, formatRelative } from "@/shared/utils/format/format";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import ActivitySheet from "../components/ActivitySheet.vue";
import PlaybackBar from "../components/PlaybackBar.vue";
import ReplayControls from "../components/ReplayControls.vue";
import ReplayStage from "../components/ReplayStage.vue";
import SessionIdentity from "../components/SessionIdentity.vue";
import SessionInfoSheet from "../components/SessionInfoSheet.vue";
import ReplayLenses from "../components/ReplayLenses.vue";
import { useSessionLenses, type ActivityItem } from "../composables/useSessionActivity";
import { useScrubber } from "../composables/useScrubber";
import { useSessionOwner } from "../composables/useSessionOwner";
import { useSessionPlayback } from "../composables/useSessionPlayback";
import { useReplayFullscreen } from "../composables/useReplayFullscreen";
import { useSystemShare } from "@/shared/composables/share/useSystemShare";
import { useSourceMaps } from "../composables/useSourceMaps";
import { sessionLink } from "../utils/activityText";
import { timelineMarks } from "../utils/timelineMarks";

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
const scrubber = useScrubber(player);
const lenses = useSessionLenses(playback.lanes, playback.origin, player.time);
const marks = computed(() => timelineMarks(lenses.story.value, playback.duration.value));

const session = computed(() => playback.detail.value?.session ?? null);
const { owner, attributes } = useSessionOwner(session);
const person = computed(() => owner.value.name ?? owner.value.email);
const opened = shallowRef<ActivityItem | null>(null);
const infoOpen = ref(false);
const fullscreen = useReplayFullscreen();
const { share } = useSystemShare();

const server = computed(() => {
  const workspace = app.value;
  const credentials = workspace ? credentialsOf(workspace.accountId) : null;
  return workspace && credentials ? { credentials, appId: workspace.id } : null;
});

const sourceMaps = useSourceMaps(
  computed(() => {
    const version = session.value?.version_name;
    return version && server.value ? { ...server.value, version } : null;
  }),
);

function linkAt(ms?: number): string | undefined {
  const current = session.value;
  if (!current || !server.value) return undefined;
  return sessionLink(server.value.credentials.endpoint, server.value.appId, current.id, ms);
}

function shareSession(): void {
  const current = session.value;
  if (!current) return;
  const version = current.version_name ? ` · v${current.version_name}` : "";
  void share({
    title: t("replay.share.sessionTitle", { device: title.value }),
    text: `${title.value}${version} · ${recorded.value}`,
    url: linkAt(player.time.value),
  });
}

const title = computed(() =>
  recordedDeviceLabel(
    { ...session.value?.device, model_name: session.value?.model_name },
    t("replay.title"),
  ),
);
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
  const query = new URLSearchParams({
    session: current.id,
    name: ownedDeviceLabel(person.value, title.value),
  });
  f7router.navigate(`/${kind}/${encodeURIComponent(current.device_uuid)}/?${query.toString()}`);
}
</script>

<style scoped>
:global(.app-page:has(.replay-layout) > .page-content) {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding-top: 0;
  padding-bottom: calc(var(--app-bottom-inset) + 8px);
}
</style>
