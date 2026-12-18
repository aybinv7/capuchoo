import type { RecordingAsset } from "@capuchoo/replay";
import { insightsApi } from "@/shared/api/insights";
import { credentialsOf } from "@/shared/session/useSession";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/**
 * The files one of the device's recordings referenced - its stylesheets, fonts and images - which a
 * live screen needs too. Watching has no server answer of its own for them, so the session the
 * watch was opened from lends its list; with none, the screen draws unstyled rather than not at all.
 */
export function useRecordingAssets(recordingId: string | null) {
  const { app } = useWorkspace();
  const assets = shallowRef<readonly RecordingAsset[] | null>(null);
  const controller = new AbortController();

  onMounted(async () => {
    const current = app.value;
    const credentials = current ? credentialsOf(current.accountId) : null;
    if (!recordingId || !credentials) {
      assets.value = [];
      return;
    }
    try {
      const detail = await insightsApi.recording(credentials, recordingId);
      if (!controller.signal.aborted) assets.value = detail.assets ?? [];
    } catch (error) {
      if (controller.signal.aborted) return;
      console.warn("[live] could not read the session's files", error);
      assets.value = [];
    }
  });
  onScopeDispose(() => controller.abort());

  return assets;
}
