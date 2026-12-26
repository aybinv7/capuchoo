import type { Device } from "../../db/schema";
import type { Deps } from "../../http/context";
import { deleteDevice } from "../../repositories/devices";
import { auditChange, type ChangeActor } from "../change-actor";

/** Forgets a device and its assignment; an installed app registers again on its next check. */
export async function removeDevice(deps: Deps, actor: ChangeActor, device: Device): Promise<void> {
  await deleteDevice(deps.db, device.id);
  await auditChange(deps.db, actor, {
    action: "device.remove",
    targetType: "device",
    targetId: device.id,
  });
}
