import { requireDeliverRole, type AppAccess } from "../../access/app-access";
import type { Db } from "../../db/database";
import type { Bundle, NativeBuild } from "../../db/schema";
import { findBundle, findNativeBuild } from "../../repositories/artefacts";
import { channelsServing } from "../../repositories/channels";

/** An uploaded release, told apart by the table it lives in. */
export type StoredRelease =
  | { kind: "bundles"; row: Bundle }
  | { kind: "natives"; row: NativeBuild };

export async function findRelease(
  db: Db,
  kind: StoredRelease["kind"],
  id: string,
): Promise<StoredRelease | undefined> {
  if (kind === "bundles") {
    const row = await findBundle(db, id);
    return row && { kind, row };
  }
  const row = await findNativeBuild(db, id);
  return row && { kind, row };
}

/** Editing a release takes the role of every environment it is for or served on. */
export async function requireReleaseRole(
  db: Db,
  access: AppAccess,
  release: StoredRelease,
  action: string,
): Promise<void> {
  const serving = await channelsServing(db, release.row.id);
  const environments = new Set([
    release.row.flavour,
    ...serving.map((channel) => channel.environment),
  ]);
  for (const environment of environments) requireDeliverRole(access, environment, action);
}
