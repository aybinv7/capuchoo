import { isFlavour, type Environment } from "@capuchoo/core";
import type { Db } from "../../db/database";
import type { Channel } from "../../db/schema";
import type { Deps } from "../../http/context";
import { badRequest, conflict, isUniqueViolation, notFound } from "../../lib/errors";
import { isUuid } from "../../repositories/apps";
import { createChannel, findChannel, findChannelByName } from "../../repositories/channels";
import { auditChange, type ChangeActor } from "../change-actor";
import { publishChannel } from "../live-events";
import { requireChannelName } from "./channel-name";

export interface ChannelRequest {
  name: string;
  kind: Channel["kind"];
  /** Taken from the base for a client channel. */
  environment?: unknown;
  /** The release channel a client channel follows, by id or name. */
  base?: string;
  isPublic: boolean;
  allowDeviceSelfSet: boolean;
}

async function followedBase(db: Db, appId: string, reference: string): Promise<Channel> {
  const base = isUuid(reference)
    ? await findChannel(db, reference)
    : await findChannelByName(db, appId, reference);
  if (!base || base.app_id !== appId) throw notFound(`Base channel "${reference}"`);
  if (base.kind !== "release")
    throw badRequest("A client channel follows a release channel, not another client channel");
  return base;
}

async function placeOf(
  db: Db,
  appId: string,
  request: ChannelRequest,
): Promise<{ environment: Environment; baseChannelId: string | null }> {
  if (request.kind === "client") {
    const base = await followedBase(db, appId, request.base ?? "prod");
    if (request.environment !== undefined && request.environment !== base.environment)
      throw badRequest(`A client channel serves its base's environment (${base.environment})`);
    return { environment: base.environment, baseChannelId: base.id };
  }
  if (!isFlavour(request.environment))
    throw badRequest("environment is required: dev, staging or prod");
  return { environment: request.environment, baseChannelId: null };
}

/** Adds an empty channel to an app; it serves nothing until a release is delivered to it. */
export async function createAppChannel(
  deps: Deps,
  actor: ChangeActor,
  request: ChannelRequest,
): Promise<Channel> {
  const { app } = actor.access;
  const name = requireChannelName(request.name);
  const { environment, baseChannelId } = await placeOf(deps.db, app.id, request);
  try {
    const channel = await createChannel(deps.db, {
      appId: app.id,
      name,
      environment,
      kind: request.kind,
      baseChannelId,
      isPublic: request.isPublic,
      allowDeviceSelfSet: request.allowDeviceSelfSet,
    });
    deps.cache.invalidate(`app:${app.id}`);
    await auditChange(deps.db, actor, {
      action: "channel.create",
      targetType: "channel",
      targetId: channel.id,
      details: { channel: name, environment, kind: request.kind, base: baseChannelId },
    });
    publishChannel(deps, channel);
    return channel;
  } catch (error) {
    if (isUniqueViolation(error))
      throw conflict(`Channel "${name}" already exists`, "channel_exists");
    throw error;
  }
}
