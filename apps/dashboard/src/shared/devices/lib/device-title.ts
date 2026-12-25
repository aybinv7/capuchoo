import { deviceLabel, modelLabel, type NamedDevice } from "@capuchoo/core";

export type { NamedDevice };

/** The name a device goes by: its own name, else its hardware, else `Unknown device`. */
export function deviceTitle(device: NamedDevice): string {
  return deviceLabel(device) ?? "Unknown device";
}

/** A recorded session, or a row like it, with the phone the recorder described. */
export interface RecordedOn {
  device_id: string;
  model_name?: string | null | undefined;
  device: { model?: string | null; manufacturer?: string | null } | null;
}

/** The hardware a session was recorded on, else the id the device reported. */
export function sessionDeviceTitle(session: RecordedOn): string {
  return modelLabel({ ...session.device, model_name: session.model_name }) ?? session.device_id;
}
