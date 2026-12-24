import type { Deps } from "../http/context";
import { findAppByBundleId } from "../repositories/apps";

/** The app and flavour behind a bundle id, kept for a few seconds: devices ask it all day. */
export function cachedIdentity(deps: Deps, bundleId: string) {
  return deps.cache.get("identity", bundleId, () => findAppByBundleId(deps.db, bundleId));
}
