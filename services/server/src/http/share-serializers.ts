import type { ActiveShareLink } from "../repositories/share-links";

const iso = (value: Date | string | null): string | null =>
  value ? new Date(value).toISOString() : null;

/** One active link. `url` is null for someone who could not have made it. */
export function serializeShareLink(link: ActiveShareLink, url: string | null) {
  return {
    id: link.id,
    url,
    target: link.channel_id ? ("channel" as const) : ("build" as const),
    channel_id: link.channel_id,
    channel_name: link.channel_name,
    native_id: link.native_id,
    version_name: link.version_name,
    version_code: link.version_code,
    environment: link.channel_environment ?? link.flavour,
    created_at: iso(link.created_at),
    created_by: link.created_by_email,
    expires_at: iso(link.expires_at),
    downloads: link.downloads,
    last_download_at: iso(link.last_download_at),
  };
}
