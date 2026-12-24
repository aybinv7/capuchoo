import type { SettingKind, SettingShape, SettingValue } from "@capuchoo/core";
import { request, type Credentials } from "./http";

/** One typed setting of `GET /api/apps/:id/settings`. */
export interface ServerSetting extends SettingShape {
  key: string;
  description: string;
  default: SettingValue;
  /** The channels with a value of their own; every other channel is served the default. */
  channels: Record<string, SettingValue>;
  revision: number;
  updated_at: string;
  updated_by: string | null;
}

export interface ServerSettingChange {
  id: string;
  action: string;
  details: unknown;
  by: string | null;
  with_key: boolean;
  at: string;
}

/** What a person typed to let a change reach production; null when production keeps what it has. */
interface Confirmed {
  confirm: string | null;
}

/** The setting as it was when the change was made from it; the server refuses a stale one. */
interface Revised {
  revision: number;
}

export interface NewSetting extends Confirmed {
  key: string;
  kind: SettingKind;
  description: string;
  minimum: number | null;
  maximum: number | null;
  choices: readonly string[] | null;
  value: SettingValue;
}

/** Only what is given changes; the key and the kind stay, because installed apps read them. */
export interface SettingEdit extends Revised {
  description?: string;
  minimum?: number | null;
  maximum?: number | null;
  choices?: readonly string[] | null;
}

/** `channel` null is the default; `value` null takes the channel's own value away. */
export interface SettingValueChange extends Revised, Confirmed {
  channel: string | null;
  value: SettingValue | null;
}

const path = (appId: string, key?: string) =>
  `/api/apps/${appId}/settings${key === undefined ? "" : `/${encodeURIComponent(key)}`}`;

/** The settings an app reads while it runs, changed without shipping a release. */
export const appSettingsApi = {
  list: (credentials: Credentials, appId: string) =>
    request<{ settings: ServerSetting[]; untyped: unknown[] }>(credentials, "GET", path(appId)),

  history: (credentials: Credentials, appId: string, key: string, limit = 30) =>
    request<ServerSettingChange[]>(
      credentials,
      "GET",
      `${path(appId, key)}/history?limit=${limit}`,
    ),

  create: (credentials: Credentials, appId: string, setting: NewSetting) =>
    request<ServerSetting>(credentials, "POST", path(appId), setting),

  edit: (credentials: Credentials, appId: string, key: string, edit: SettingEdit) =>
    request<ServerSetting>(credentials, "PATCH", path(appId, key), edit),

  changeValue: (credentials: Credentials, appId: string, key: string, change: SettingValueChange) =>
    request<ServerSetting>(credentials, "PUT", `${path(appId, key)}/value`, change),

  remove: (
    credentials: Credentials,
    appId: string,
    key: string,
    { revision, confirm }: Revised & Confirmed,
  ) => {
    const query = new URLSearchParams({ revision: String(revision) });
    if (confirm !== null) query.set("confirm", confirm);
    return request<void>(credentials, "DELETE", `${path(appId, key)}?${query}`);
  },
};
