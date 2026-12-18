import type { SafeArea } from "@capuchoo/core";
import {
  useLiveReplayer,
  useLiveReplayerDisposal,
  type AssetMap,
  type RecordingAsset,
} from "@capuchoo/replay";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { credentialsOf } from "@/shared/session/useSession";
import { loadAssetBlobs } from "./useAssetBlobs";

/**
 * A device's screen as it streams, drawn once its stylesheets are blobs on this phone and its
 * safe-area insets are known: drawn before, the replay would sit higher than the phone and every
 * point and tap would land too high. Events that arrive earlier are held, then drawn in order.
 */
export function useLiveStage(input: {
  root: Ref<HTMLElement | null>;
  stage: Ref<HTMLElement | null>;
  assets: Ref<readonly RecordingAsset[] | null>;
  safeArea: Ref<SafeArea | null>;
  insetsKnown: Ref<boolean>;
}) {
  const { app } = useWorkspace();
  const map = shallowRef<AssetMap>(new Map());
  const assetsReady = ref(false);
  let release: (() => void) | null = null;
  let controller: AbortController | null = null;
  let signature = "";
  let held: unknown[] = [];

  const live = useLiveReplayer({
    root: input.root,
    stage: input.stage,
    assets: map,
    safeArea: input.safeArea,
  });
  useLiveReplayerDisposal(live);

  const canDraw = computed(() => assetsReady.value && input.insetsKnown.value);

  watch(
    [input.assets, input.safeArea],
    async ([list, insets]) => {
      const current = app.value;
      const credentials = current ? credentialsOf(current.accountId) : null;
      if (!list || !credentials) return;
      const next = `${list.map((asset) => asset.id).join(",")}|${JSON.stringify(insets)}`;
      if (next === signature) return;
      signature = next;
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const blobs = await loadAssetBlobs(credentials, list, insets, signal);
        if (signal.aborted) {
          blobs.release();
          return;
        }
        release?.();
        release = blobs.release;
        map.value = blobs.map;
      } catch (error) {
        if (signal.aborted) return;
        console.warn("[live] the app's files could not load; drawing without them", error);
      }
      assetsReady.value = true;
    },
    { immediate: true },
  );

  watch(canDraw, (ready) => {
    if (!ready || held.length === 0) return;
    const events = held;
    held = [];
    live.push(events);
  });

  onScopeDispose(() => {
    controller?.abort();
    release?.();
  });

  return {
    live,
    canDraw,
    push(events: unknown[]): void {
      if (canDraw.value) live.push(events);
      else held.push(...events);
    },
  };
}
