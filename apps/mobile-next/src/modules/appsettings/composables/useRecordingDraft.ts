import type { RecordingMode, RecordingTrigger } from "@capuchoo/core";
import { copyDraft, draftChanges, type RecordingDraft } from "../utils/recordingDraft";

/**
 * A local copy of the app layer that the controls edit, so nothing reaches devices until it is
 * saved on purpose. While untouched it follows the server; once edited it holds still, so a
 * background refresh never throws away what is being changed.
 */
export function useRecordingDraft(saved: Readonly<Ref<RecordingDraft>>) {
  const draft = ref<RecordingDraft>(copyDraft(saved.value));
  const changes = computed(() => draftChanges(saved.value, draft.value));
  const dirty = computed(() => changes.value.length > 0);

  watch(saved, (next) => {
    if (!dirty.value) draft.value = copyDraft(next);
  });

  return {
    draft,
    changes,
    dirty,
    setMode(mode: RecordingMode) {
      draft.value.mode = mode;
    },
    setWifiOnly(wifiOnly: boolean) {
      draft.value.wifiOnly = wifiOnly;
    },
    toggleTrigger(trigger: RecordingTrigger, on: boolean) {
      const rest = draft.value.triggers.filter((item) => item !== trigger);
      draft.value.triggers = on ? [...rest, trigger] : rest;
    },
    reset() {
      draft.value = copyDraft(saved.value);
    },
  };
}
