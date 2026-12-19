import type { RecordingMode, RecordingTrigger } from "@capuchoo/core";

export interface RecordingDraft {
  mode: RecordingMode;
  triggers: RecordingTrigger[];
  wifiOnly: boolean;
}

export type DraftChange =
  | { key: "mode"; from: RecordingMode; to: RecordingMode }
  | { key: "triggers"; added: RecordingTrigger[]; removed: RecordingTrigger[] }
  | { key: "wifiOnly"; to: boolean };

/** What the draft changes against what the server holds, one entry per field that differs. */
export function draftChanges(saved: RecordingDraft, draft: RecordingDraft): DraftChange[] {
  const changes: DraftChange[] = [];
  if (saved.mode !== draft.mode) changes.push({ key: "mode", from: saved.mode, to: draft.mode });
  const added = draft.triggers.filter((trigger) => !saved.triggers.includes(trigger));
  const removed = saved.triggers.filter((trigger) => !draft.triggers.includes(trigger));
  if (added.length > 0 || removed.length > 0) changes.push({ key: "triggers", added, removed });
  if (saved.wifiOnly !== draft.wifiOnly) changes.push({ key: "wifiOnly", to: draft.wifiOnly });
  return changes;
}

export function copyDraft(source: RecordingDraft): RecordingDraft {
  return { mode: source.mode, triggers: [...source.triggers], wifiOnly: source.wifiOnly };
}
