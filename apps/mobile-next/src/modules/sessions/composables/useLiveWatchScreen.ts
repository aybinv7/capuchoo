import { useLiveWatch } from "@capuchoo/replay";
import { liveApi } from "@/shared/api/live";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";
import { useDeviceLiveSwitch } from "./useDeviceLiveSwitch";
import { useLiveStage } from "./useLiveStage";
import { useRecordingAssets } from "./useRecordingAssets";

/** Safe-area insets come with the socket's first viewport message; a recorder too old to send one never does. */
const INSETS_WAIT_MS = 1500;

/**
 * Watching a device's screen as it is used. The socket opens only while the device's rule has it
 * live - asking otherwise is refused - so a developer's go-live switch is what starts the picture.
 */
export function useLiveWatchScreen(input: {
  deviceUuid: string;
  recordingId: string | null;
  root: Ref<HTMLElement | null>;
  stage: Ref<HTMLElement | null>;
}) {
  const { app } = useWorkspace();
  const device = ref<string | null>(input.deviceUuid || null);
  const switcher = useDeviceLiveSwitch(device);
  const assets = useRecordingAssets(input.recordingId);
  const insetsTimedOut = ref(false);

  let stage: ReturnType<typeof useLiveStage> | null = null;
  const watcher = useLiveWatch({
    deviceUuid: device,
    enabled: switcher.live,
    startWatch: (deviceUuid) => {
      const current = app.value;
      const credentials = current ? credentialsOf(current.accountId) : null;
      if (!credentials) return Promise.reject(new Error("signed out"));
      return liveApi.watch(credentials, deviceUuid);
    },
    onEvents: (events) => stage?.push(events),
  });

  stage = useLiveStage({
    root: input.root,
    stage: input.stage,
    assets,
    safeArea: watcher.safeArea,
    insetsKnown: computed(() => watcher.safeArea.value !== null || insetsTimedOut.value),
  });

  const timer = setTimeout(() => (insetsTimedOut.value = true), INSETS_WAIT_MS);
  onScopeDispose(() => clearTimeout(timer));

  return { switcher, state: watcher.state, rate: watcher.rate, live: stage.live };
}
