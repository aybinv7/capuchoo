import type { SettingShape, SettingValue } from "@capuchoo/core";
import type { ConfigEntry } from "./settings.types";

/** A typed remote setting as the server serializes it (`serializeSetting`). */
export interface RemoteSetting extends SettingShape {
  key: string;
  description: string;
  default: SettingValue;
  /** The channels that have a value of their own, by name. */
  channels: Record<string, SettingValue>;
  /** Sent back with a change, so one made from an old copy is refused. */
  revision: number;
  updated_at: string;
  updated_by: string | null;
}

/** `GET /api/apps/:id/settings`: the typed ones, and the entries nobody gave a type yet. */
export interface RemoteSettingsList {
  settings: RemoteSetting[];
  untyped: ConfigEntry[];
}

export interface SettingChangeEntry {
  id: string;
  action: string;
  details: unknown;
  by: string | null;
  with_key: boolean;
  at: string;
}

export interface NewSetting extends SettingShape {
  key: string;
  description: string;
  value: SettingValue;
  confirm: string | null;
}

export interface SettingEdit {
  key: string;
  revision: number;
  description: string;
  minimum?: number | null;
  maximum?: number | null;
  choices?: readonly string[] | null;
}

export interface SettingValueChange {
  key: string;
  revision: number;
  /** Null is the default every channel follows. */
  channel: string | null;
  /** Null takes the channel's own value away. */
  value: SettingValue | null;
  confirm: string | null;
}

export interface SettingRemoval {
  key: string;
  revision: number;
  confirm: string | null;
}
