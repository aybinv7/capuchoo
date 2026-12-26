import { requireDeliverRole } from "../../access/app-access";
import type { Channel, Device } from "../../db/schema";
import type { Deps } from "../../http/context";
import { notFound } from "../../lib/errors";
import { assignDeviceChannel } from "../../repositories/devices";
import { auditChange, type ChangeActor } from "../change-actor";
import { publishDevice } from "../live-events";

/** Puts one device on a channel whatever the app asks for; null gives it back its own channel. */
export async function assignDevice(
  deps: Deps,
  actor: ChangeActor,
  device: Device,
  channel: Channel | null,
) {
  const { access } = actor;
  if (channel) {
    if (channel.app_id !== access.app.id) throw notFound("Channel");
    requireDeliverRole(access, channel.environment, "Assigning a device");
  }
  const updated = await assignDeviceChannel(deps.db, device.id, channel?.id ?? null);
  publishDevice(deps, access.app.id, {
    device_uuid: updated.id,
    device_id: updated.device_id,
    channel_id: updated.channel_id,
    assigned_channel_id: updated.assigned_channel_id,
    event: "assigned",
    status: null,
    version: updated.version_name,
    version_code: updated.version_code,
    model: updated.model,
    at: deps.now().toISOString(),
  });
  await auditChange(deps.db, actor, {
    action: "device.assign",
    targetType: "device",
    targetId: device.id,
    details: { channel: channel?.name ?? null },
  });
  return updated;
}
