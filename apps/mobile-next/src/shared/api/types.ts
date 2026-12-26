import type { RecordingAsset, RecordingSegment } from "@capuchoo/replay";
import type { AppRole } from "@capuchoo/core";
import type { OrganizationRole } from "@/shared/database/schema";

/** The server's JSON, as `services/server/src/http/serializers.ts` writes it. */

export interface LoginResponse {
  token: string;
  expires_at: string;
  user: { id: string; email: string; full_name: string };
}

export interface ServerApp {
  id: string;
  name: string;
  app_id: string;
  platform: string;
  organization_id: string;
  icon_url?: string | null;
  prod_role?: AppRole;
  /** Absent from servers that predate one build for every channel. */
  shared_builds_from?: number | null;
  role?: AppRole;
  counts?: { channels: number; devices: number; bundles: number; natives: number };
}

export interface MeResponse {
  user: { id: string; email: string; full_name: string | null; role?: "instance_admin" };
  organizations: Array<{
    id: string;
    name: string;
    slug: string;
    role: OrganizationRole | null;
  }>;
  apps: ServerApp[];
}

export type ServerEnvironment = "dev" | "staging" | "prod";

export interface ServerChannel {
  id: string;
  name: string;
  app_id: string;
  environment: ServerEnvironment | null;
  kind?: "release" | "client";
  base_channel_id?: string | null;
  android_enabled?: boolean;
  paused?: boolean;
  current_native_id?: string | null;
  current_bundle_id?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
}

interface ServerArtefactBase {
  id: string;
  app_id: string;
  platform: string;
  version_name: string;
  flavour: ServerEnvironment | null;
  size_bytes: number;
  sha256?: string | null;
  checksum?: string | null;
  signed?: boolean;
  required: boolean;
  release_notes: string | null;
  uploaded_by?: string | null;
  created_at: string;
  channels?: string[];
}

export interface ServerNative extends ServerArtefactBase {
  version_code: number;
  signing_cert_sha256: string | null;
  min_sdk: number | null;
}

export interface ServerBundle extends ServerArtefactBase {
  min_native_version: number | null;
}

export interface ArtefactsResponse {
  bundles: ServerBundle[];
  natives: ServerNative[];
  channels: ServerChannel[];
}

export interface ChannelHealthRow {
  channel_id: string;
  devices: number;
  active_24h: number;
  on_current: number;
  installs_24h: number;
  failures_24h: number;
}

export interface DailyActivity {
  day: string;
  checks: number;
  installs: number;
  failures: number;
  devices: number;
}

export interface AppStatsResponse {
  days: number;
  totals: {
    checks: number;
    installs: number;
    failures: number;
    devices: number;
    active_24h: number;
    success_rate: number | null;
  };
  daily: DailyActivity[];
  versions?: VersionShare[];
  channels: ChannelHealthRow[];
}

export interface VersionShare {
  version: string;
  platform: string;
  devices: number;
}

export interface ChannelHistoryRow {
  id: number;
  action: string;
  from_version: string | null;
  to_version: string | null;
  to_id: string | null;
  reason: string | null;
  actor_email: string | null;
  created_at: string;
}

export interface PointRequest {
  native_id?: string;
  bundle_id?: string;
  rollback?: boolean;
  reason?: string;
}

export interface ServerNotification {
  id: string;
  app_id: string | null;
  kind: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  created_at: string;
  read_at: string | null;
}

export interface NotificationPreferences {
  push_available: boolean;
  kinds: Array<{ kind: string; min_role: string; push: boolean }>;
}

export interface RecordingStatsResponse {
  days: number;
  totals: {
    sessions: number;
    error_sessions: number;
    reports: number;
    devices: number;
    bytes: number;
    duration_ms: number;
    live_now: number;
    error_rate: number | null;
    avg_duration_ms: number | null;
  };
  daily: Array<{ day: string; sessions: number; error_sessions: number; devices: number }>;
  starts: Array<{ start: string; sessions: number }>;
  versions: Array<{
    version: string;
    sessions: number;
    error_sessions: number;
    devices: number;
    last_seen: string;
  }>;
  issues: { open: number; regressed: number; new: number };
  recorders: { total: number; online: number; degraded: number; live_rules: number };
}

export interface ServerIssue {
  id: string;
  message: string;
  frame: string | null;
  status: "open" | "resolved" | "regressed";
  occurrences: number;
  sessions: number;
  devices: number;
  first_version: string | null;
  last_version: string | null;
  first_seen: string;
  last_seen: string;
  resolved_at: string | null;
}

export interface ServerRecording {
  id: string;
  /** The device's server id, which live watch and assist take; `device_id` is what it reports. */
  device_uuid: string;
  device_id: string;
  platform: string;
  version_name: string | null;
  version_code: number | null;
  channel: string | null;
  start: string;
  note: string | null;
  device: Record<string, unknown> | null;
  /** What the phone's model is sold as; absent from servers that do not know. */
  model_name?: string | null;
  /** What the app has on that phone now, such as who is signed in; absent from older servers. */
  attributes?: Record<string, unknown> | null;
  started_at: string;
  ended_at: string;
  duration_ms: number;
  segment_count: number;
  size_bytes: number;
  error_count: number;
  finished: boolean;
  live: boolean;
}

export interface ServerIssueSession {
  id: string;
  device_id: string;
  device?: Record<string, unknown> | null;
  model_name?: string | null;
  attributes?: Record<string, unknown> | null;
  version_name: string | null;
  note: string | null;
  started_at: string;
  offset_ms: number;
  occurrences: number;
}

export interface RecordingDetailResponse {
  session: ServerRecording;
  segments: RecordingSegment[];
  assets: RecordingAsset[];
}

export interface WatchTicket {
  room: string;
  ticket: string;
  socket_url: string;
}

export interface ServerRecordingRule {
  id: string;
  scope: string;
  channel_id: string | null;
  device_uuid: string | null;
  live_until: string | null;
}
