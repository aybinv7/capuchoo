import type { Db } from "../../db/database";
import type { Deps } from "../../http/context";
import { conflict } from "../../lib/errors";
import { softDeleteBundle, softDeleteNativeBuild } from "../../repositories/artefacts";
import { channelsServing } from "../../repositories/channels";
import { auditChange, type ChangeActor } from "../change-actor";
import type { StoredRelease } from "./stored-release";

/** Refuses while a channel still serves the release. */
export async function requireUnservedRelease(db: Db, releaseId: string): Promise<void> {
  const serving = await channelsServing(db, releaseId);
  if (serving.length === 0) return;
  throw conflict(
    `Still served by ${serving.map((channel) => channel.name).join(", ")}. Point those channels elsewhere first.`,
    "still_served",
  );
}

/** Deletes a release and its file. Phones that installed it keep running it. */
export async function removeRelease(
  deps: Deps,
  actor: ChangeActor,
  release: StoredRelease,
): Promise<void> {
  const { id, storage_key, version_name } = release.row;
  await requireUnservedRelease(deps.db, id);
  if (release.kind === "bundles") await softDeleteBundle(deps.db, id, deps.now());
  else await softDeleteNativeBuild(deps.db, id, deps.now());
  deps.tasks.run("artefact delete", () => deps.storage.delete(storage_key));
  await auditChange(deps.db, actor, {
    action: `${release.kind === "bundles" ? "bundle" : "native"}.delete`,
    targetType: release.kind,
    targetId: id,
    details: { version: version_name },
  });
  deps.cache.invalidate(`app:${actor.access.app.id}`);
}
