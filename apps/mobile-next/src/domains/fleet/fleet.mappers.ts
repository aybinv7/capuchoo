import { deviceLabel as nameOf, type NamedDevice } from "@capuchoo/core";
import type {
  ServerActivityEvent,
  ServerDevice,
  ServerDeviceDetail,
  ServerDeviceEvent,
  ServerDeviceRef,
} from "@/shared/api/fleet.types";
import type { DeviceEventTable, DeviceTable } from "@/shared/database/schema";
import { ownedDeviceLabel, ownerLabel } from "@/shared/utils/device/deviceOwner";

/** The name a person would recognise a device by, most specific first. */
export function deviceLabel(
  device: NamedDevice & { custom_id: string | null; id: string },
): string {
  return device.custom_id || (nameOf(device) ?? device.id.slice(0, 8));
}

export function toDevice(accountId: string, row: ServerDevice | ServerDeviceDetail): DeviceTable {
  return {
    account_id: accountId,
    id: row.id,
    app_id: row.app_id,
    device_id: row.device_id,
    custom_id: row.custom_id,
    platform: row.platform,
    is_emulator: row.is_emulator ? 1 : 0,
    version_name: row.version_name,
    version_builtin: row.version_builtin,
    version_code: row.version_code,
    version_os: row.version_os,
    channel_id: row.channel_id,
    channel_name: row.channel_name ?? null,
    device_name: row.device_name,
    manufacturer: row.manufacturer,
    model: row.model,
    model_name: row.model_name ?? null,
    attributes: JSON.stringify(row.attributes ?? {}),
    summary: "summary" in row && row.summary ? JSON.stringify(row.summary) : null,
    last_seen_at: row.last_seen_at,
    created_at: row.created_at,
  };
}

function toEvent(
  accountId: string,
  appId: string,
  deviceUuid: string,
  label: string | null,
  row: ServerDeviceEvent,
): DeviceEventTable {
  return {
    account_id: accountId,
    id: String(row.id),
    app_id: appId,
    device_uuid: deviceUuid,
    device_label: label,
    kind: row.kind,
    action: row.action,
    category: row.category,
    status: row.status,
    version_from: row.version_from,
    version_to: row.version_to,
    error: row.error,
    created_at: row.created_at,
  };
}

export function toDeviceEvents(
  accountId: string,
  appId: string,
  deviceUuid: string,
  rows: readonly ServerDeviceEvent[],
): DeviceEventTable[] {
  return rows.map((row) => toEvent(accountId, appId, deviceUuid, null, row));
}

function refLabel(ref: ServerDeviceRef | null): string | null {
  return ref ? ownedDeviceLabel(ownerLabel(ref.attributes), deviceLabel(ref)) : null;
}

export function toActivity(
  accountId: string,
  appId: string,
  rows: readonly ServerActivityEvent[],
): DeviceEventTable[] {
  return rows
    .filter((row) => row.device)
    .map((row) => toEvent(accountId, appId, row.device!.id, refLabel(row.device), row));
}
