import { isValidBundleId, type Environment } from "@capuchoo/core";
import type { Deps } from "../../http/context";
import { badRequest, conflict, isUniqueViolation, notFound } from "../../lib/errors";
import { addIdentifier, removeIdentifier } from "../../repositories/apps";
import { auditChange, type ChangeActor } from "../change-actor";
import { requireSeparateBuilds } from "../shared-builds";

export interface IdentifierRequest {
  bundleId: string;
  platform: "android" | "ios" | "all";
  /** Null serves every flavour. */
  flavour: Environment | null;
}

/** Lets installed apps with this application id find the app here. */
export async function registerIdentifier(
  deps: Deps,
  actor: ChangeActor,
  request: IdentifierRequest,
) {
  const { app } = actor.access;
  const { bundleId, flavour, platform } = request;
  if (!isValidBundleId(bundleId))
    throw badRequest(`"${bundleId}" is not a valid bundle identifier`);
  if (flavour !== null) requireSeparateBuilds(app, bundleId);
  try {
    const row = await addIdentifier(deps.db, { appId: app.id, bundleId, platform, flavour });
    deps.cache.invalidate("identity");
    await auditChange(deps.db, actor, {
      action: "identifier.add",
      targetType: "identifier",
      targetId: row.id,
      details: { bundle_id: bundleId, flavour },
    });
    return row;
  } catch (error) {
    if (isUniqueViolation(error))
      throw conflict(`${bundleId} is already registered.`, "identifier_taken");
    throw error;
  }
}

/** Refuses to take away the identifier the app was created with. */
export function requireSpareIdentifier(actor: ChangeActor, bundleId: string): void {
  if (bundleId === actor.access.app.app_id)
    throw conflict("The app's primary identifier cannot be removed.", "primary_identifier");
}

/** Takes an identifier away: installed apps with that application id are no longer served. */
export async function unregisterIdentifier(
  deps: Deps,
  actor: ChangeActor,
  bundleId: string,
): Promise<void> {
  requireSpareIdentifier(actor, bundleId);
  if (!(await removeIdentifier(deps.db, actor.access.app.id, bundleId)))
    throw notFound("Identifier");
  deps.cache.invalidate("identity");
  await auditChange(deps.db, actor, {
    action: "identifier.remove",
    targetType: "identifier",
    details: { bundle_id: bundleId },
  });
}
