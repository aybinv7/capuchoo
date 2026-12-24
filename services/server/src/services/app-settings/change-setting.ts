import { requireDeliverRole, type AppAccess } from "../../access/app-access";
import { hasAppRole } from "../../access/policy";
import { actorColumns } from "../../auth/principal";
import type { Deps } from "../../http/context";
import { conflict, forbidden } from "../../lib/errors";
import { deleteAppSetting, lockAppSettings, saveAppSetting } from "../../repositories/app-settings";
import { writeAudit } from "../../repositories/audit";
import type { SettingActor, SettingChange, SettingPlan } from "./change.types";
import { planSettingChange } from "./plan-change";

/**
 * What a setting is belongs to the app's admins. Its values move like a release: a developer's to
 * move, and whoever may deliver to production once production is served something else.
 */
export function requireSettingRole(access: AppAccess, plan: SettingPlan): void {
  if (plan.change.type !== "value" && !hasAppRole(access.role, "admin"))
    throw forbidden("Adding, editing and deleting settings requires admin on this app.");
  requireDeliverRole(access, plan.phrase === null ? "dev" : "prod", "Changing a setting");
}

/**
 * The one writer of typed settings: the dashboard's routes and the MCP tools both come here. The
 * change is worked out again under a lock, refused when the setting moved since `revision` or when
 * production would be served something else without `confirm`, and written with its audit entry in
 * one transaction.
 */
export async function changeSetting(
  deps: Deps,
  actor: SettingActor,
  change: SettingChange,
  guard: { revision: number | null; confirm: string | null },
): Promise<SettingPlan> {
  const { access, principal } = actor;
  const plan = await deps.db.transaction().execute(async (trx) => {
    await lockAppSettings(trx, access.app.id);
    const planned = await planSettingChange(trx, access.app.id, change);
    requireSettingRole(access, planned);
    if (!planned.changes) return planned;
    if (planned.revision !== guard.revision) {
      throw conflict(
        `Somebody changed "${change.key}" in the meantime. Look at it again first.`,
        "setting_changed",
      );
    }
    if (planned.phrase !== null && guard.confirm !== planned.phrase) {
      throw conflict(
        `This changes what production is served. Confirm it with "${planned.phrase}".`,
        "confirm_production",
        { confirm: planned.phrase, effects: planned.effects },
      );
    }
    const settingId =
      planned.next === null
        ? planned.settingId
        : await saveAppSetting(trx, access.app.id, planned.next, {
            userId: principal.userId,
            now: deps.now(),
          });
    if (planned.next === null) await deleteAppSetting(trx, access.app.id, change.key);
    const who = actorColumns(principal);
    const production = planned.effects
      .filter((effect) => effect.environment === "prod")
      .map((effect) => effect.channel);
    await writeAudit(trx, {
      organizationId: access.app.organization_id,
      appId: access.app.id,
      actorUserId: who.actor_user_id,
      actorApiKeyId: who.actor_api_key_id,
      action: planned.audit.action,
      targetType: "setting",
      targetId: settingId,
      details: {
        ...planned.audit.details,
        ...(production.length > 0 ? { production: production.join(", ") } : {}),
        ...actor.auditDetails,
      },
      ip: actor.ip,
    });
    return planned;
  });
  deps.cache.invalidate(`app:${access.app.id}`);
  return plan;
}
