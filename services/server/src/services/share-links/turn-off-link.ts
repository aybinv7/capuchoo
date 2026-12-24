import { actorColumns } from "../../auth/principal";
import type { Deps } from "../../http/context";
import { notFound } from "../../lib/errors";
import { writeAudit } from "../../repositories/audit";
import { findShareLink, revokeShareLink } from "../../repositories/share-links";
import type { ShareActor } from "./create-link";

/** Ends a link now, for good. Ending one that already ended changes nothing and is not an error. */
export async function turnOffShareLink(
  deps: Deps,
  actor: ShareActor,
  linkId: string,
): Promise<void> {
  const { app } = actor.access;
  const link = await findShareLink(deps.db, linkId);
  if (!link || link.app_id !== app.id) throw notFound("Share link");
  const { actor_user_id, actor_api_key_id } = actorColumns(actor.principal);
  await deps.db.transaction().execute(async (trx) => {
    if (!(await revokeShareLink(trx, link.id, deps.now()))) return;
    await writeAudit(trx, {
      organizationId: app.organization_id,
      appId: app.id,
      actorUserId: actor_user_id,
      actorApiKeyId: actor_api_key_id,
      action: "share.revoke",
      targetType: "share",
      targetId: link.id,
      details: { downloads: link.downloads },
      ip: actor.ip,
    });
  });
}
