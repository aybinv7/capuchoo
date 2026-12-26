import type { RecordingRule } from "../db/schema";
import type { Deps } from "../http/context";
import { deleteRule } from "../repositories/recording-rules";
import { deleteSession } from "../repositories/recording-sessions";
import { auditChange, type ChangeActor } from "./change-actor";

/** Deletes a recorded session and the files it is made of. */
export async function removeRecording(
  deps: Deps,
  actor: ChangeActor,
  sessionId: string,
): Promise<void> {
  const keys = await deleteSession(deps.db, sessionId);
  deps.tasks.run("recording delete", async () => {
    for (const key of keys) await deps.storage.delete(key);
  });
  await auditChange(deps.db, actor, {
    action: "recording.delete",
    targetType: "recording",
    targetId: sessionId,
  });
}

/** Takes a rule away: its devices follow the wider rule again, or the defaults. */
export async function removeRecordingRule(
  deps: Deps,
  actor: ChangeActor,
  rule: RecordingRule,
): Promise<void> {
  const { app } = actor.access;
  await deleteRule(deps.db, rule.id);
  deps.cache.invalidate(`app:${app.id}`);
  deps.hub.publish({
    type: "recording_rule",
    appId: app.id,
    data: { id: rule.id, scope: rule.scope, removed: true },
  });
  await auditChange(deps.db, actor, {
    action: "recording_rule.delete",
    targetType: "recording_rule",
    targetId: rule.id,
    details: { scope: rule.scope },
  });
}
