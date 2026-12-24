import { servedSetting, type SettingValue } from "@capuchoo/core";
import type { Deps } from "../../http/context";
import { listAppSettings } from "../../repositories/app-settings";
import { cachedIdentity } from "../cached-app";

/**
 * What an installed app is served on a channel. An app nobody registered, or one without settings,
 * is served none, and a channel that does not exist the defaults: asking is never a mistake. The
 * settings are kept once per app, whatever channels are asked for.
 */
export async function servedSettings(
  deps: Deps,
  bundleId: string,
  channel: string | null,
): Promise<Record<string, SettingValue>> {
  const identity = await cachedIdentity(deps, bundleId);
  if (!identity) return {};
  const appId = identity.app.id;
  const settings = await deps.cache.get(`app:${appId}`, "settings", () =>
    listAppSettings(deps.db, appId),
  );
  return Object.fromEntries(
    settings.map((setting) => [setting.key, servedSetting(setting.values, channel)]),
  );
}
