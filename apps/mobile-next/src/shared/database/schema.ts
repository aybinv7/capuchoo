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

export interface Database {
  account: AccountTable;
  organization: OrganizationTable;
  app: AppTable;
}
