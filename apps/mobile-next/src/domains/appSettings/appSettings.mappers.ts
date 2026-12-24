import type { SettingShape, SettingValue, SettingValues } from "@capuchoo/core";
import type { Selectable } from "kysely";
import type { ServerSetting, ServerSettingChange } from "@/shared/api/appSettings";
import type { AppSettingTable, SettingChangeTable } from "@/shared/database/schema";

/** A setting as the screens and the rules in `@capuchoo/core` take it. */
export interface AppSetting extends SettingShape, SettingValues {
  key: string;
  description: string;
  revision: number;
  updatedAt: string;
  updatedBy: string | null;
}

export interface SettingChange {
  id: string;
  action: string;
  details: Readonly<Record<string, unknown>>;
  by: string | null;
  withKey: boolean;
  at: string;
}

function parse(json: string | null): unknown {
  if (json === null) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

const isValue = (value: unknown): value is SettingValue =>
  typeof value === "boolean" || typeof value === "number" || typeof value === "string";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function toSettingRow(
  accountId: string,
  appId: string,
  setting: ServerSetting,
): AppSettingTable {
  return {
    account_id: accountId,
    app_id: appId,
    key: setting.key,
    kind: setting.kind,
    description: setting.description,
    minimum: setting.minimum,
    maximum: setting.maximum,
    choices: setting.choices ? JSON.stringify(setting.choices) : null,
    default_value: JSON.stringify(setting.default),
    channels: JSON.stringify(setting.channels),
    revision: setting.revision,
    updated_at: setting.updated_at,
    updated_by: setting.updated_by,
  };
}

/** Null for a row whose value cannot be read: showing a guess would invite saving it. */
export function fromSettingRow(row: Selectable<AppSettingTable>): AppSetting | null {
  const value = parse(row.default_value);
  if (!isValue(value)) return null;
  const choices = parse(row.choices);
  return {
    key: row.key,
    kind: row.kind,
    description: row.description,
    minimum: row.minimum,
    maximum: row.maximum,
    choices: Array.isArray(choices) ? choices.map(String) : null,
    default: value,
    channels: Object.fromEntries(
      Object.entries(asRecord(parse(row.channels))).filter(
        (entry): entry is [string, SettingValue] => isValue(entry[1]),
      ),
    ),
    revision: row.revision,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}

export function toChangeRow(
  accountId: string,
  appId: string,
  key: string,
  change: ServerSettingChange,
): SettingChangeTable {
  return {
    account_id: accountId,
    id: change.id,
    app_id: appId,
    key,
    action: change.action,
    details: JSON.stringify(change.details ?? {}),
    actor: change.by,
    with_key: change.with_key ? 1 : 0,
    created_at: change.at,
  };
}

export function fromChangeRow(row: Selectable<SettingChangeTable>): SettingChange {
  return {
    id: row.id,
    action: row.action,
    details: asRecord(parse(row.details)),
    by: row.actor,
    withKey: row.with_key === 1,
    at: row.created_at,
  };
}
