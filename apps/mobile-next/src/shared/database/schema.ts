import type { AppRole, SettingKind, ShareTarget } from "@capuchoo/core";

/**
 * What the phone keeps of every server it is signed in to, plus what only this phone knows. Rows a
 * server owns carry `account_id`: two accounts can reach the same server, and switching between
 * them must never show one account's data under the other. Booleans are 0/1, timestamps ISO
 * strings, ids the server's UUIDs.
 */

export type OrganizationRole = "owner" | "admin" | "member";
export type Environment = "dev" | "staging" | "prod";

export interface AccountTable {
  /** Local id: one per user per server, so signing in again replaces rather than duplicates. */
  id: string;
  endpoint: string;
  user_id: string;
  email: string;
  full_name: string;
  instance_admin: number;
  /** 1 once the server refused the stored token; the rows stay readable until a new sign-in. */
  needs_sign_in: number;
  synced_at: string | null;
  created_at: string;
}

export interface OrganizationTable {
  account_id: string;
  id: string;
  name: string;
  slug: string;
  role: OrganizationRole | null;
}

export interface AppTable {
  account_id: string;
  id: string;
  organization_id: string;
  bundle_id: string;
  name: string;
  platform: string;
  role: AppRole;
  /** The weakest role that may deliver to prod: `admin` unless the app lowered it. */
  prod_role: AppRole;
  icon_url: string | null;
  channel_count: number;
  device_count: number;
  native_count: number;
  bundle_count: number;
  /**
   * The app's first build number counted over all flavours, when it builds once for every channel.
   * Null when a channel serves its own flavour only, or the server is too old to say.
   */
  shared_builds_from: number | null;
}

export type ChannelKind = "release" | "client";

export interface ChannelTable {
  account_id: string;
  id: string;
  app_id: string;
  name: string;
  environment: Environment | null;
  kind: ChannelKind;
  base_channel_id: string | null;
  /** 0 when the channel refuses Android builds. */
  android_enabled: number;
  paused: number;
  current_native_id: string | null;
  current_bundle_id: string | null;
  updated_at: string | null;
  /** Health from `/apps/:id/stats`, as of `app_stats.synced_at`. */
  devices: number;
  active_24h: number;
  on_current: number;
  installs_24h: number;
  failures_24h: number;
}

export interface NativeBuildTable {
  account_id: string;
  id: string;
  app_id: string;
  version_name: string;
  version_code: number;
  flavour: Environment | null;
  size_bytes: number;
  sha256: string | null;
  signed: number;
  signing_cert_sha256: string | null;
  required: number;
  release_notes: string | null;
  min_sdk: number | null;
  uploaded_by: string | null;
  /** JSON array of the names of the channels serving it now. */
  channels: string;
  created_at: string;
}

export interface BundleTable {
  account_id: string;
  id: string;
  app_id: string;
  version_name: string;
  flavour: Environment | null;
  size_bytes: number;
  sha256: string | null;
  signed: number;
  min_native_version: number | null;
  required: number;
  release_notes: string | null;
  uploaded_by: string | null;
  channels: string;
  created_at: string;
}

export interface AppStatsTable {
  account_id: string;
  app_id: string;
  days: number;
  checks: number;
  installs: number;
  failures: number;
  devices: number;
  active_24h: number;
  /** Null until anything was installed or failed in the window. */
  success_rate: number | null;
  /** JSON array of `{ day, checks, installs, failures, devices }`, oldest first. */
  daily: string;
  /** JSON array of `{ version, platform, devices }` seen in the window, largest first. */
  versions: string;
  synced_at: string;
}

export interface ChannelEventTable {
  account_id: string;
  id: number;
  channel_id: string;
  action: string;
  from_version: string | null;
  to_version: string | null;
  to_id: string | null;
  reason: string | null;
  actor_email: string | null;
  created_at: string;
}

export type DownloadStatus = "queued" | "downloading" | "paused" | "ready" | "failed";

/**
 * One APK in the phone's library. The file itself is the plugin's, named by `artefact_id`; this
 * row is what the screens read, so a library survives a restart and lists without touching disk.
 */
export interface DownloadTable {
  account_id: string;
  artefact_id: string;
  app_id: string;
  app_name: string;
  bundle_id: string;
  version_name: string;
  version_code: number;
  flavour: Environment | null;
  /** What the server recorded; the plugin refuses a file that hashes differently. */
  expected_sha256: string | null;
  expected_bytes: number;
  status: DownloadStatus;
  bytes: number;
  error: string | null;
  /** From the finished file, read by Android - not the server's word for it. */
  package_name: string | null;
  signing_cert_sha256: string | null;
  created_at: string;
  updated_at: string;
}

/** One entry of an account's inbox, as the server keeps it; `data` is its JSON payload. */
export interface NotificationTable {
  account_id: string;
  id: string;
  app_id: string | null;
  kind: string;
  data: string;
  created_at: string;
  read_at: string | null;
}

/** What session recording saw in one app over a window; lists are JSON, oldest day first. */
export interface RecordingStatsTable {
  account_id: string;
  app_id: string;
  days: number;
  sessions: number;
  error_sessions: number;
  reports: number;
  devices: number;
  live_now: number;
  error_rate: number | null;
  avg_duration_ms: number | null;
  issues_open: number;
  issues_regressed: number;
  issues_new: number;
  recorders_total: number;
  recorders_online: number;
  /** JSON array of `{ day, sessions, error_sessions }`. */
  daily: string;
  /** JSON array of `{ version, sessions, error_sessions, devices }`, highest version first. */
  versions: string;
  synced_at: string;
}

export type IssueStatus = "open" | "resolved" | "regressed";

/** An error grouped across sessions, as the server fingerprints it. */
export interface IssueTable {
  account_id: string;
  id: string;
  app_id: string;
  message: string;
  frame: string | null;
  status: IssueStatus;
  occurrences: number;
  sessions: number;
  devices: number;
  first_version: string | null;
  last_version: string | null;
  first_seen: string;
  last_seen: string;
  resolved_at: string | null;
}

/** A recorded session; one with a note is a problem report. */
export interface RecordingTable {
  account_id: string;
  id: string;
  app_id: string;
  /** The device's server id, which live watch and assist address; empty before migration 006. */
  device_uuid: string;
  device_id: string;
  platform: string;
  version_name: string | null;
  version_code: number | null;
  channel: string | null;
  start: string;
  note: string | null;
  /** JSON object the recorder reported about the device, with the server's `model_name`. */
  device: string;
  /** JSON object of what the app has on that phone; null when the server does not say. */
  attributes: string | null;
  started_at: string;
  ended_at: string;
  duration_ms: number;
  segment_count: number;
  size_bytes: number;
  error_count: number;
  finished: number;
  live: number;
}

/** Where an issue happened: a session and how far into it. */
export interface IssueSessionTable {
  account_id: string;
  app_id: string;
  issue_id: string;
  session_id: string;
  device_id: string;
  /** The phone in words, null on rows stored before migration 011. */
  device_label: string | null;
  /** JSON object of what the app has on that phone; null when the server does not say. */
  attributes: string | null;
  version_name: string | null;
  note: string | null;
  started_at: string;
  offset_ms: number;
  occurrences: number;
}

export type DevicePlatform = "android" | "ios" | "web";

/** A device of an app, as `/apps/:id/devices` lists it; `summary` once its page was opened. */
export interface DeviceTable {
  account_id: string;
  id: string;
  app_id: string;
  /** The id the device reports; `id` is the server's. */
  device_id: string;
  custom_id: string | null;
  platform: DevicePlatform;
  is_emulator: number;
  version_name: string | null;
  version_builtin: string | null;
  version_code: number | null;
  version_os: string | null;
  channel_id: string | null;
  channel_name: string | null;
  device_name: string | null;
  manufacturer: string | null;
  model: string | null;
  /** What the model is sold as, null when the server does not know its code. */
  model_name: string | null;
  /** JSON object of the attributes the app set on the device. */
  attributes: string;
  /** JSON of the detail's 30-day summary, null until the device's page fetched it. */
  summary: string | null;
  last_seen_at: string;
  created_at: string;
}

/** An update event of one device: a check, a download, an install, a failure. */
export interface DeviceEventTable {
  account_id: string;
  id: string;
  app_id: string;
  device_uuid: string;
  /** How the app-wide feed names the device; null on a device's own timeline. */
  device_label: string | null;
  kind: string;
  action: string;
  category: string;
  status: string | null;
  version_from: string | null;
  version_to: string | null;
  error: string | null;
  created_at: string;
}

export type BuildStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";
export type BuildKind = "ota" | "native" | "pipeline";

/** A build: a CI pipeline run or a CLI deploy, from `/apps/:id/builds?scope=top`. */
export interface BuildTable {
  account_id: string;
  id: string;
  app_id: string;
  kind: BuildKind;
  status: BuildStatus;
  source: string;
  title: string | null;
  trigger: string | null;
  workflow: string | null;
  version_name: string | null;
  version_code: number | null;
  flavour: Environment | null;
  commit_sha: string | null;
  ref: string | null;
  pipeline_url: string | null;
  actor_email: string | null;
  bundle_id: string | null;
  native_id: string | null;
  error: string | null;
  /** JSON array of the channel names its deploys published to. */
  channels: string;
  child_count: number;
  /** JSON of `{ jobs, events, children, plan }` once its page fetched it. */
  detail: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

/** A layer of what devices record: the app's, a channel's or a device's patch over the defaults. */
export interface RecordingRuleTable {
  account_id: string;
  id: string;
  app_id: string;
  scope: "app" | "channel" | "device";
  channel_id: string | null;
  device_uuid: string | null;
  /** JSON of the `RecordingPolicyPatch` this layer sets. */
  policy: string;
  /** Until then the scope records live; null when it does not. */
  live_until: string | null;
  updated_at: string;
}

/** A public download link that still works, as the server last listed it. */
export interface ShareLinkTable {
  account_id: string;
  id: string;
  app_id: string;
  /** Null when this account may see the link but could not have made it. */
  url: string | null;
  target: ShareTarget;
  channel_id: string | null;
  channel_name: string | null;
  native_id: string | null;
  version_name: string | null;
  version_code: number | null;
  environment: Environment | null;
  created_by: string | null;
  created_at: string;
  expires_at: string;
  downloads: number;
  last_download_at: string | null;
}

/** One typed setting an app reads while it runs. */
export interface AppSettingTable {
  account_id: string;
  app_id: string;
  key: string;
  kind: SettingKind;
  description: string;
  minimum: number | null;
  maximum: number | null;
  /** JSON list of texts; null unless `kind` is `choice`. */
  choices: string | null;
  /** JSON of the value every channel without its own is served. */
  default_value: string;
  /** JSON object: channel name to the value it is served instead. */
  channels: string;
  revision: number;
  updated_at: string;
  updated_by: string | null;
}

/** One line of a setting's history, from the server's audit log. */
export interface SettingChangeTable {
  account_id: string;
  id: string;
  app_id: string;
  key: string;
  action: string;
  /** JSON of the audit entry: from, to, and the channel when it is about one. */
  details: string;
  actor: string | null;
  with_key: number;
  created_at: string;
}

export interface Database {
  account: AccountTable;
  organization: OrganizationTable;
  app: AppTable;
  channel: ChannelTable;
  native_build: NativeBuildTable;
  bundle: BundleTable;
  app_stats: AppStatsTable;
  channel_event: ChannelEventTable;
  download: DownloadTable;
  notification: NotificationTable;
  recording_stats: RecordingStatsTable;
  issue: IssueTable;
  recording: RecordingTable;
  issue_session: IssueSessionTable;
  device: DeviceTable;
  device_event: DeviceEventTable;
  build: BuildTable;
  recording_rule: RecordingRuleTable;
  share_link: ShareLinkTable;
  app_setting: AppSettingTable;
  setting_change: SettingChangeTable;
}
