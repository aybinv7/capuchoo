import { SHARE_LINK_LIMITS, type Environment, type ShareTarget } from "@capuchoo/core";
import { requireDeliverRole, type AppAccess } from "../../access/app-access";
import { actorColumns, type Principal } from "../../auth/principal";
import type { Deps } from "../../http/context";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { findNativeBuild } from "../../repositories/artefacts";
import { writeAudit } from "../../repositories/audit";
import { findChannel } from "../../repositories/channels";
import {
  countActiveShareLinks,
  insertShareLink,
  type ShareTargetIds,
} from "../../repositories/share-links";

const DAY_MS = 86_400_000;

export interface ShareRequest {
  target: ShareTarget;
  /** The channel's or the build's id. */
  id: string;
  days: number;
}

export interface ShareActor {
  access: AppAccess;
  principal: Principal;
  ip: string;
}

interface Target {
  ids: ShareTargetIds;
  environment: Environment;
  details: Record<string, unknown>;
}

async function resolveTarget(deps: Deps, appId: string, request: ShareRequest): Promise<Target> {
  if (request.target === "channel") {
    const channel = await findChannel(deps.db, request.id);
    if (!channel || channel.app_id !== appId) throw notFound("Channel");
    return {
      ids: { channelId: channel.id, nativeId: null },
      environment: channel.environment,
      details: { channel: channel.name },
    };
  }
  const build = await findNativeBuild(deps.db, request.id);
  if (!build || build.app_id !== appId) throw notFound("Native build");
  if (build.platform !== "android")
    throw badRequest("Only an Android build can be downloaded from a link", "not_android");
  return {
    ids: { channelId: null, nativeId: build.id },
    environment: build.flavour,
    details: { version: build.version_name, version_code: build.version_code },
  };
}

/**
 * Makes a link that lets anyone download a build. It hands the app to people outside the
 * organization, so it takes the role that delivers to the same environment.
 */
export async function createShareLink(
  deps: Deps,
  actor: ShareActor,
  request: ShareRequest,
): Promise<string> {
  const { app } = actor.access;
  const target = await resolveTarget(deps, app.id, request);
  requireDeliverRole(actor.access, target.environment, "Sharing a build");
  const now = deps.now();
  if ((await countActiveShareLinks(deps.db, app.id, now)) >= SHARE_LINK_LIMITS.activePerApp)
    throw conflict(
      `This app already has ${SHARE_LINK_LIMITS.activePerApp} active links. Turn off the ones nobody needs first.`,
      "too_many_links",
    );
  const expiresAt = new Date(now.getTime() + request.days * DAY_MS);
  const { actor_user_id, actor_api_key_id } = actorColumns(actor.principal);
  return deps.db.transaction().execute(async (trx) => {
    const link = await insertShareLink(trx, {
      ...target.ids,
      appId: app.id,
      createdBy: actor.principal.userId,
      createdAt: now,
      expiresAt,
    });
    await writeAudit(trx, {
      organizationId: app.organization_id,
      appId: app.id,
      actorUserId: actor_user_id,
      actorApiKeyId: actor_api_key_id,
      action: "share.create",
      targetType: "share",
      targetId: link.id,
      details: { ...target.details, expires_at: expiresAt.toISOString() },
      ip: actor.ip,
    });
    return link.id;
  });
}
