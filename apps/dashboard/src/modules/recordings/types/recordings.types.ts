import type {
  RECORDING_LIMITS,
  RecorderHealth,
  RecordingDeviceFacts,
  RecordingPolicy,
  RecordingPolicyPatch,
  RecordingRuleScope,
} from "@capuchoo/core";
import type { RecordingAsset, RecordingSegment } from "@capuchoo/replay";

export type {
  ConsoleLaneEntry,
  DatabaseColumn,
  DatabaseLaneEntry,
  DatabaseSnapshot,
  LaneName,
  Lanes,
  MarkerLaneEntry,
  NetworkLaneEntry,
  PerfLaneEntry,
  RecordingAsset,
  RecordingSegment,
  StepLaneEntry,
  TelemetryLaneEntry,
} from "@capuchoo/replay";

export interface RecordingSession {
  id: string;
  session_key: string;
  device_uuid: string | null;
  device_id: string;
  platform: string;
  version_name: string;
  version_code: number | null;
  channel: string | null;
  start: string;
  mode: string;
  note: string | null;
  device: RecordingDeviceFacts | null;
  /** What the model is sold as; null when the server does not know the code. */
  model_name: string | null;
  recorder: string | null;
  started_at: string;
  ended_at: string;
  duration_ms: number;
  segment_count: number;
  event_count: number;
  size_bytes: number;
  error_count: number;
  finished: boolean;
  last_segment_at: string;
  live: boolean;
}

export interface RecordingDetail {
  session: RecordingSession;
  segments: RecordingSegment[];
  assets: RecordingAsset[];
}

export interface RecordingPage {
  sessions: RecordingSession[];
  nextCursor: string | null;
}

export interface RecordingFilters {
  deviceId: string | null;
  version: string | null;
  errors: boolean;
  start: string | null;
}

export interface RecordingRule {
  id: string;
  scope: RecordingRuleScope;
  channel_id: string | null;
  device_uuid: string | null;
  policy: RecordingPolicyPatch;
  live_until: string | null;
  updated_at: string;
}

export interface RecordingRules {
  rules: RecordingRule[];
  defaults: RecordingPolicy;
  limits: typeof RECORDING_LIMITS;
}

/** The latest health a device's recorder reported with its policy request. */
export interface RecorderCheckIn {
  device_id: string;
  device_uuid: string | null;
  custom_id: string | null;
  model: string | null;
  model_name: string | null;
  manufacturer: string | null;
  platform: string;
  version_name: string;
  channel: string | null;
  health: RecorderHealth | null;
  seen_at: string;
  online: boolean;
}

export type IssueStatus = "open" | "resolved" | "regressed";
export type IssueFilter = "unresolved" | "resolved" | "all";

/** One error grouped across sessions. */
export interface RecordingIssueRow {
  id: string;
  message: string;
  frame: string | null;
  status: IssueStatus;
  occurrences: number;
  sessions: number;
  devices: number;
  first_version: string;
  last_version: string;
  first_seen: string;
  last_seen: string;
}

/** A session an error happened in, with how far into it. */
export interface IssueSession {
  id: string;
  device_id: string;
  device: RecordingDeviceFacts | null;
  /** What the model is sold as; null when the server does not know the code. */
  model_name: string | null;
  platform: string;
  version_name: string;
  start: string;
  note: string | null;
  started_at: string;
  offset_ms: number;
  occurrences: number;
}
