import type { AppAccess } from "../access/app-access";
import { actorColumns, type Principal } from "../auth/principal";
import type { Db } from "../db/database";
import { writeAudit } from "../repositories/audit";

/** Who makes a change, on which app and from where. */
export interface ChangeActor {
  access: AppAccess;
  principal: Principal;
  ip: string | null;
  /** Added to every audit entry the change writes, such as why it was made. */
  auditDetails?: Record<string, unknown>;
}

export interface ChangeEntry {
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
}

/** Writes a change to the audit log in the name of whoever made it. */
export function auditChange(db: Db, actor: ChangeActor, entry: ChangeEntry): Promise<void> {
  const { app } = actor.access;
  const { actor_user_id, actor_api_key_id } = actorColumns(actor.principal);
  const details = { ...entry.details, ...actor.auditDetails };
  return writeAudit(db, {
    organizationId: app.organization_id,
    appId: app.id,
    actorUserId: actor_user_id,
    actorApiKeyId: actor_api_key_id,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId ?? null,
    ...(Object.keys(details).length > 0 ? { details } : {}),
    ip: actor.ip,
  });
}
