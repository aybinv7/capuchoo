import { isFlavour } from "@capuchoo/core";
import type { Db } from "../../db/database";
import type { Channel, ChannelUpdate } from "../../db/schema";
import type { Deps } from "../../http/context";
import { badRequest, conflict, isUniqueViolation } from "../../lib/errors";
import { moveChannelConfig } from "../../repositories/app-config";
import { clientsOf, hasEverPointed, updateChannel } from "../../repositories/channels";
import { auditChange, type ChangeActor } from "../change-actor";
import { publishChannel } from "../live-events";
import { requireChannelName } from "./channel-name";

/** The switches of a channel: who it serves, and who may put a phone on it. */
export const CHANNEL_SWITCHES = [
  "is_public",
  "allow_dev",
  "allow_emulator",
  "ios_enabled",
  "android_enabled",
  "allow_device_self_set",
] as const;
export type ChannelSwitch = (typeof CHANNEL_SWITCHES)[number];

export interface ChannelEdit extends Partial<Record<ChannelSwitch, boolean>> {
  name?: string;
  environment?: unknown;
}

async function requireMovableEnvironment(db: Db, channel: Channel): Promise<void> {
  if (channel.kind === "client")
    throw conflict("A client channel's environment follows its base", "environment_locked");
  const [pointed, clients] = await Promise.all([
    hasEverPointed(db, channel.id),
    clientsOf(db, channel.id),
  ]);
  if (pointed || clients.length > 0)
    throw conflict(
      "This channel has already served releases; its environment is fixed. Create a new channel instead.",
      "environment_locked",
    );
}

/** What an edit would write: only what differs from the channel as it is, once it is allowed. */
export async function planChannelEdit(
  db: Db,
  channel: Channel,
  edit: ChannelEdit,
): Promise<ChannelUpdate> {
  const patch: ChannelUpdate = {};
  for (const name of CHANNEL_SWITCHES) {
    const value = edit[name];
    if (value !== undefined && value !== channel[name]) patch[name] = value;
  }
  if (edit.name !== undefined && edit.name !== channel.name)
    patch.name = requireChannelName(edit.name);
  if (edit.environment !== undefined && edit.environment !== channel.environment) {
    if (!isFlavour(edit.environment)) throw badRequest("environment must be dev, staging or prod");
    await requireMovableEnvironment(db, channel);
    patch.environment = edit.environment;
  }
  return patch;
}

/** Changes a channel's name, environment or switches. A new name keeps its remote settings. */
export async function editChannel(
  deps: Deps,
  actor: ChangeActor,
  channel: Channel,
  edit: ChannelEdit,
): Promise<Channel> {
  const { app } = actor.access;
  const patch = await planChannelEdit(deps.db, channel, edit);
  if (Object.keys(patch).length === 0) return channel;
  try {
    const updated = await deps.db.transaction().execute(async (trx) => {
      const row = await updateChannel(trx, channel.id, patch);
      if (row.name !== channel.name) await moveChannelConfig(trx, app.id, channel.name, row.name);
      return row;
    });
    deps.cache.invalidate(`app:${app.id}`);
    await auditChange(deps.db, actor, {
      action: "channel.update",
      targetType: "channel",
      targetId: channel.id,
      details: { channel: updated.name, ...patch },
    });
    publishChannel(deps, updated);
    return updated;
  } catch (error) {
    if (isUniqueViolation(error))
      throw conflict("A channel by that name already exists", "channel_exists");
    throw error;
  }
}
