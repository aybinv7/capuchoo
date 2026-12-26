import type { Deps } from "../../http/context";
import { updateBundleMeta, updateNativeMeta } from "../../repositories/artefacts";
import { auditChange, type ChangeActor } from "../change-actor";
import { requireReleaseRole, type StoredRelease } from "./stored-release";

export interface ReleaseEdit {
  required?: boolean;
  release_notes?: string | null;
}

/** Changes a release's notes, or whether phones must install it. */
export async function editRelease(
  deps: Deps,
  actor: ChangeActor,
  release: StoredRelease,
  edit: ReleaseEdit,
): Promise<StoredRelease> {
  await requireReleaseRole(deps.db, actor.access, release, "Editing a release");
  if (Object.keys(edit).length === 0) return release;
  const { id } = release.row;
  const updated: StoredRelease =
    release.kind === "bundles"
      ? { kind: "bundles", row: await updateBundleMeta(deps.db, id, edit) }
      : { kind: "natives", row: await updateNativeMeta(deps.db, id, edit) };
  deps.cache.invalidate(`app:${actor.access.app.id}`);
  await auditChange(deps.db, actor, {
    action: `${release.kind === "bundles" ? "bundle" : "native"}.update`,
    targetType: release.kind,
    targetId: id,
    details: {
      version: updated.row.version_name,
      changed: Object.keys(edit),
      ...(edit.required === undefined ? {} : { required: edit.required }),
    },
  });
  return updated;
}
