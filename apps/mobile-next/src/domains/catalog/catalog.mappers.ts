import type {
  AppStatsResponse,
  ArtefactsResponse,
  ChannelHistoryRow,
  ServerEnvironment,
} from "@/shared/api/types";
import type {
  AppStatsTable,
  BundleTable,
  ChannelEventTable,
  ChannelTable,
  Environment,
  NativeBuildTable,
} from "@/shared/database/schema";

export interface AppCatalog {
  channels: ChannelTable[];
  natives: NativeBuildTable[];
  bundles: BundleTable[];
  stats: AppStatsTable;
}

const ENVIRONMENTS: ReadonlySet<string> = new Set(["dev", "staging", "prod"]);

function environment(value: ServerEnvironment | null | undefined): Environment | null {
  return value && ENVIRONMENTS.has(value) ? value : null;
}

const bit = (value: boolean | null | undefined): number => (value ? 1 : 0);

/**
 * One app's catalogue as the phone keeps it. Only Android artefacts: this app installs APKs, and an
 * iOS build listed here would offer a download that cannot work. Health comes from the stats call
 * and is joined onto each channel, so a screen reads one row per channel.
 */
export function toCatalog(
  accountId: string,
  appId: string,
  artefacts: ArtefactsResponse,
  stats: AppStatsResponse,
  at: string,
): AppCatalog {
  const health = new Map(stats.channels.map((row) => [row.channel_id, row]));
  return {
    channels: artefacts.channels.map((row) => {
      const h = health.get(row.id);
      return {
        account_id: accountId,
        id: row.id,
        app_id: appId,
        name: row.name,
        environment: environment(row.environment),
        kind: row.kind === "client" ? "client" : "release",
        base_channel_id: row.base_channel_id ?? null,
        android_enabled: bit(row.android_enabled ?? true),
        paused: bit(row.paused),
        current_native_id: row.current_native_id ?? null,
        current_bundle_id: row.current_bundle_id ?? null,
        updated_at: row.updated_at ?? row.created_at ?? null,
        devices: h?.devices ?? 0,
        active_24h: h?.active_24h ?? 0,
        on_current: h?.on_current ?? 0,
        installs_24h: h?.installs_24h ?? 0,
        failures_24h: h?.failures_24h ?? 0,
      };
    }),
    natives: artefacts.natives
      .filter((row) => row.platform === "android")
      .map((row) => ({
        account_id: accountId,
        id: row.id,
        app_id: appId,
        version_name: row.version_name,
        version_code: row.version_code,
        flavour: environment(row.flavour),
        size_bytes: row.size_bytes ?? 0,
        sha256: row.sha256 ?? row.checksum ?? null,
        signed: bit(row.signed),
        signing_cert_sha256: row.signing_cert_sha256,
        required: bit(row.required),
        release_notes: row.release_notes,
        min_sdk: row.min_sdk,
        uploaded_by: row.uploaded_by ?? null,
        channels: JSON.stringify(row.channels ?? []),
        created_at: row.created_at,
      })),
    bundles: artefacts.bundles
      .filter((row) => row.platform === "android")
      .map((row) => ({
        account_id: accountId,
        id: row.id,
        app_id: appId,
        version_name: row.version_name,
        flavour: environment(row.flavour),
        size_bytes: row.size_bytes ?? 0,
        sha256: row.sha256 ?? row.checksum ?? null,
        signed: bit(row.signed),
        min_native_version: row.min_native_version,
        required: bit(row.required),
        release_notes: row.release_notes,
        uploaded_by: row.uploaded_by ?? null,
        channels: JSON.stringify(row.channels ?? []),
        created_at: row.created_at,
      })),
    stats: {
      account_id: accountId,
      app_id: appId,
      days: stats.days,
      checks: stats.totals.checks,
      installs: stats.totals.installs,
      failures: stats.totals.failures,
      devices: stats.totals.devices,
      active_24h: stats.totals.active_24h,
      success_rate: stats.totals.success_rate,
      daily: JSON.stringify(stats.daily),
      versions: JSON.stringify(stats.versions ?? []),
      synced_at: at,
    },
  };
}

export function toChannelEvents(
  accountId: string,
  channelId: string,
  rows: ChannelHistoryRow[],
): ChannelEventTable[] {
  return rows.map((row) => ({
    account_id: accountId,
    id: Number(row.id),
    channel_id: channelId,
    action: row.action,
    from_version: row.from_version,
    to_version: row.to_version,
    to_id: row.to_id,
    reason: row.reason,
    actor_email: row.actor_email,
    created_at: row.created_at,
  }));
}

/** The channel names a build row is served by. Malformed JSON reads as none, never as a throw. */
export function servingChannels(json: string): string[] {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((n): n is string => typeof n === "string") : [];
  } catch {
    return [];
  }
}
