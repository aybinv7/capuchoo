import type { AppRole } from "@capuchoo/core";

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
}
