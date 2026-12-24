import type { App, NativeBuild, ShareLink } from "../../db/schema";
import type { Deps } from "../../http/context";
import { findApp } from "../../repositories/apps";
import { findNativeBuild } from "../../repositories/artefacts";
import { findChannel } from "../../repositories/channels";
import { findShareLink } from "../../repositories/share-links";
import { readShareToken } from "./token";

/** Why an address gives nothing; each one is said differently to the person who opened it. */
export type ClosedReason = "unknown" | "expired" | "turned_off" | "unavailable";

export type OpenedLink =
  | { open: true; link: ShareLink; app: App; build: NativeBuild }
  | { open: false; reason: ClosedReason };

const closed = (reason: ClosedReason): OpenedLink => ({ open: false, reason });

/** The build a link gives now: its own, or what its channel serves to Android phones today. */
async function sharedBuildId(deps: Deps, link: ShareLink): Promise<string | null> {
  if (link.native_id) return link.native_id;
  const channel = link.channel_id ? await findChannel(deps.db, link.channel_id) : undefined;
  if (!channel || channel.paused || !channel.android_enabled) return null;
  return channel.current_native_id;
}

/**
 * What a public token opens. Every fact is read when it is asked - the expiry, whether the link was
 * turned off, what the channel serves and whether it is paused - so nothing given out earlier
 * outlives a decision made since.
 */
export async function openShareLink(deps: Deps, token: string): Promise<OpenedLink> {
  const id = readShareToken(deps.config.SECRET_KEY, token);
  const link = id ? await findShareLink(deps.db, id) : undefined;
  if (!link) return closed("unknown");
  if (link.revoked_at) return closed("turned_off");
  if (new Date(link.expires_at) <= deps.now()) return closed("expired");
  const buildId = await sharedBuildId(deps, link);
  const [app, build] = await Promise.all([
    findApp(deps.db, link.app_id),
    buildId ? findNativeBuild(deps.db, buildId) : undefined,
  ]);
  if (!app || !build || build.platform !== "android") return closed("unavailable");
  return { open: true, link, app, build };
}
