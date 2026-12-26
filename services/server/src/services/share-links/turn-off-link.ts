import type { Deps } from "../../http/context";
import { notFound } from "../../lib/errors";
import { findShareLink, revokeShareLink } from "../../repositories/share-links";
import { auditChange, type ChangeActor } from "../change-actor";

/** Ends a link now, for good. Ending one that already ended changes nothing and is not an error. */
export async function turnOffShareLink(
  deps: Deps,
  actor: ChangeActor,
  linkId: string,
): Promise<void> {
  const { app } = actor.access;
  const link = await findShareLink(deps.db, linkId);
  if (!link || link.app_id !== app.id) throw notFound("Share link");
  await deps.db.transaction().execute(async (trx) => {
    if (!(await revokeShareLink(trx, link.id, deps.now()))) return;
    await auditChange(trx, actor, {
      action: "share.revoke",
      targetType: "share",
      targetId: link.id,
      details: { downloads: link.downloads },
    });
  });
}
