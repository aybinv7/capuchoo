import type { Db } from "../../db/database";
import type { Channel } from "../../db/schema";
import type { Deps } from "../../http/context";
import { conflict } from "../../lib/errors";
import { deleteChannelConfig } from "../../repositories/app-config";
import { clientsOf, deleteChannel } from "../../repositories/channels";
import { auditChange, type ChangeActor } from "../change-actor";

/** Refuses while client channels follow this one. */
export async function requireRemovableChannel(db: Db, channel: Channel): Promise<void> {
  const clients = await clientsOf(db, channel.id);
  if (clients.length === 0) return;
  throw conflict(
    `Client channels follow this one: ${clients.map((client) => client.name).join(", ")}. Delete them first.`,
    "has_clients",
  );
}

/** Deletes a channel with its history and its own setting values. Its releases stay. */
export async function removeChannel(
  deps: Deps,
  actor: ChangeActor,
  channel: Channel,
): Promise<void> {
  const { app } = actor.access;
  await requireRemovableChannel(deps.db, channel);
  await deps.db.transaction().execute(async (trx) => {
    await deleteChannel(trx, channel.id);
    await deleteChannelConfig(trx, app.id, channel.name);
  });
  deps.cache.invalidate(`app:${app.id}`);
  await auditChange(deps.db, actor, {
    action: "channel.delete",
    targetType: "channel",
    targetId: channel.id,
    details: { channel: channel.name },
  });
}
