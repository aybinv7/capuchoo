import type { SettingEffect, SettingShape, SettingValue } from "@capuchoo/core";
import type { AppAccess } from "../../access/app-access";
import type { Principal } from "../../auth/principal";
import type { SettingWrite } from "../../repositories/app-settings";

/** Everything that can happen to a typed setting. */
export type SettingChange =
  | ({ type: "create"; key: string; description: string; value: SettingValue } & SettingShape)
  | { type: "edit"; key: string; patch: SettingPatch }
  /** `channel` null is the default; `value` null takes the channel's own value away. */
  | { type: "value"; key: string; channel: string | null; value: SettingValue | null }
  | { type: "delete"; key: string };

/** Its kind and its key stay: installed apps read one key, expecting one kind. */
export interface SettingPatch {
  description?: string;
  minimum?: number | null;
  maximum?: number | null;
  choices?: readonly string[] | null;
}

export interface SettingActor {
  access: AppAccess;
  principal: Principal;
  ip: string | null;
  auditDetails?: Record<string, unknown>;
}

/** What a change would do, worked out before anything is written. */
export interface SettingPlan {
  change: SettingChange;
  /** Null when the setting does not exist yet. */
  revision: number | null;
  settingId: string | null;
  /** The setting as it would be; null once deleted. */
  next: SettingWrite | null;
  effects: SettingEffect[];
  /** What a person types first, when production is served something else afterwards. */
  phrase: string | null;
  changes: boolean;
  /** What the audit log says of it. */
  audit: { action: string; details: Record<string, unknown> };
}
