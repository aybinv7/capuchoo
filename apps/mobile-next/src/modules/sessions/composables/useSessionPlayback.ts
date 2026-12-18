import { parseSafeArea } from "@capuchoo/core";
import {
  appendToLanes,
  emptyLanes,
  keepReplayEvent,
  parseSegment,
  rewriteReplayEvent,
  useReplayer,
  useReplayerDisposal,
  type Lanes,
  type RecordingSegment,
} from "@capuchoo/replay";
import { toRecordings } from "@/domains/insights/insights.mappers";
import { upsertRecording } from "@/domains/insights/insights.repository";
import { inflateText, requestBytes } from "@/shared/api/binary";
import type { Credentials } from "@/shared/api/http";
import { insightsApi } from "@/shared/api/insights";
import type { RecordingDetailResponse } from "@/shared/api/types";
import { useApiFailure } from "@/shared/composables/api/useApiFailure";
import { rdb } from "@/shared/database";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { loadAssetBlobs } from "./useAssetBlobs";

const PARALLEL = 3;
const PUBLISH_MS = 120;

type ReplayEvent = Lanes["replay"][number];
export type PlaybackPhase = "detail" | "assets" | "segments" | "ready" | "failed";

/**
 * Plays one recording on the phone: its facts, then every asset as a blob, then the segments - a
 * few in flight, applied strictly in order, so the screen starts on the first while the rest
 * arrive. The player is the dashboard's (`@capuchoo/replay`), so a session plays here exactly as it
 * does there. `startAt` is milliseconds into the session, for opening at an error.
 */
export function useSessionPlayback(input: {
  recordingId: string;
  startAt: number | null;
  root: Ref<HTMLElement | null>;
  stage: Ref<HTMLElement | null>;
}) {
  const { app } = useWorkspace();
  const failure = useApiFailure();
  const player = useReplayer({ root: input.root, stage: input.stage });
  useReplayerDisposal(player);

  const detail = shallowRef<RecordingDetailResponse | null>(null);
  const lanes = shallowRef<Lanes>(emptyLanes());
  const phase = ref<PlaybackPhase>("detail");
  const loaded = ref(0);
  const error = ref<string | null>(null);
  const controller = new AbortController();
  let release: (() => void) | null = null;
  let publishing: ReturnType<typeof setTimeout> | null = null;

  const origin = computed(() => (detail.value ? Date.parse(detail.value.session.started_at) : 0));
  const duration = computed(() => detail.value?.session.duration_ms ?? 0);
  const total = computed(() => detail.value?.segments.length ?? 0);
  const hasScreen = computed(
    () => !detail.value || detail.value.segments.some((segment) => segment.full_snapshot),
  );

  function publish(): void {
    if (publishing !== null) return;
    publishing = setTimeout(() => {
      publishing = null;
      lanes.value = { ...lanes.value };
    }, PUBLISH_MS);
  }

  async function playSegments(
    credentials: Credentials,
    recordingId: string,
    segments: readonly RecordingSegment[],
    assets: ReadonlyMap<string, string>,
    safeArea: ReturnType<typeof parseSafeArea>,
  ): Promise<void> {
    const ordered = [...segments].sort((a, b) => a.seq - b.seq);
    const texts = new Map<number, Promise<string>>();
    const documents = new Set<number>();
    let next = 0;
    const startFetch = () => {
      const segment = ordered[next++];
      if (!segment) return;
      const text = requestBytes(
        credentials,
        insightsApi.segmentPath(recordingId, segment.seq),
        controller.signal,
      ).then(inflateText);
      text.catch(() => undefined);
      texts.set(segment.seq, text);
    };
    for (let i = 0; i < PARALLEL; i++) startFetch();

    for (const segment of ordered) {
      const text = await texts.get(segment.seq)!;
      texts.delete(segment.seq);
      startFetch();
      if (controller.signal.aborted) return;
      const events = parseSegment(text);
      const replay: ReplayEvent[] = [];
      for (const event of events) {
        if (event.k !== "replay") continue;
        const raw = event.d as ReplayEvent;
        if (!keepReplayEvent(raw, documents)) continue;
        rewriteReplayEvent(raw, assets, safeArea);
        replay.push(raw);
      }
      appendToLanes(lanes.value, events, `${segment.seq}`);
      publish();
      loaded.value++;
      if (replay.length > 0) player.push(replay);
    }
  }

  async function load(): Promise<void> {
    const current = app.value;
    const credentials = current ? credentialsOf(current.accountId) : null;
    if (!current || !credentials) {
      phase.value = "failed";
      error.value = failure.describe(new Error("signed out"));
      return;
    }
    try {
      phase.value = "detail";
      const response = await insightsApi.recording(credentials, input.recordingId);
      if (controller.signal.aborted) return;
      detail.value = response;
      const [row] = toRecordings(current.accountId, current.id, [[response.session]]);
      if (row) void upsertRecording(rdb, row).catch(() => undefined);
      player.setTimeline(origin.value, duration.value);
      if (input.startAt !== null) player.seek(Math.min(input.startAt, duration.value));

      phase.value = "assets";
      const safeArea = parseSafeArea(
        (response.session.device as Record<string, unknown> | null)?.safeArea,
      );
      const blobs = await loadAssetBlobs(
        credentials,
        response.assets ?? [],
        safeArea,
        controller.signal,
      );
      release = blobs.release;

      phase.value = "segments";
      await playSegments(
        credentials,
        input.recordingId,
        response.segments ?? [],
        blobs.map,
        safeArea,
      );
      if (!controller.signal.aborted) phase.value = "ready";
    } catch (cause) {
      if (controller.signal.aborted) return;
      phase.value = "failed";
      error.value = failure.describe(cause);
    }
  }

  onMounted(() => void load());
  onScopeDispose(() => {
    controller.abort();
    if (publishing !== null) clearTimeout(publishing);
    release?.();
  });

  return {
    player,
    detail,
    lanes,
    phase,
    loaded,
    total,
    error,
    origin,
    duration,
    hasScreen,
  };
}
