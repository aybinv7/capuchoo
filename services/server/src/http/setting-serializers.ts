import type { AppSetting, settingHistory } from "../repositories/app-settings";

export function serializeSetting(setting: AppSetting) {
  return {
    key: setting.key,
    kind: setting.kind,
    description: setting.description,
    minimum: setting.minimum,
    maximum: setting.maximum,
    choices: setting.choices,
    default: setting.values.default,
    channels: setting.values.channels,
    revision: setting.revision,
    updated_at: setting.updatedAt.toISOString(),
    updated_by: setting.updatedBy,
  };
}

type HistoryRow = Awaited<ReturnType<typeof settingHistory>>[number];

export function serializeSettingChange(row: HistoryRow) {
  return {
    id: String(row.id),
    action: row.action,
    details: row.details,
    by: row.actor_email,
    with_key: row.actor_api_key_id !== null,
    at: new Date(row.created_at).toISOString(),
  };
}
