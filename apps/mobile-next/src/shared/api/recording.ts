import type { RecordingPolicy, RecordingPolicyPatch, RecordingRuleScope } from "@capuchoo/core";
import { request, type Credentials } from "./http";

/** One rule of `GET /api/apps/:id/recording-rules`. */
export interface ServerRecordingRule {
  id: string;
  scope: RecordingRuleScope;
  channel_id: string | null;
  device_uuid: string | null;
  policy: RecordingPolicyPatch;
  live_until: string | null;
  updated_at: string;
}

export interface RecordingRuleChange {
  scope: RecordingRuleScope;
  channel_id?: string;
  device_id?: string;
  policy?: RecordingPolicyPatch;
  /** Minutes of live recording from now; null ends it. */
  live_minutes?: number | null;
}

/** What an app's devices record, layered app, channel, device - read and changed by a developer. */
export const recordingApi = {
  rules: (credentials: Credentials, appId: string) =>
    request<{ rules: ServerRecordingRule[]; defaults: RecordingPolicy }>(
      credentials,
      "GET",
      `/api/apps/${appId}/recording-rules`,
    ),

  change: (credentials: Credentials, appId: string, change: RecordingRuleChange) =>
    request<{ rule: ServerRecordingRule; dropped: string[] }>(
      credentials,
      "PUT",
      `/api/apps/${appId}/recording-rules`,
      change,
    ),

  remove: (credentials: Credentials, ruleId: string) =>
    request<void>(credentials, "DELETE", `/api/recording-rules/${ruleId}`),
};
