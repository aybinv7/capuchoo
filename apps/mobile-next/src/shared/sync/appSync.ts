import { createSyncBridge } from "./syncBridge";

const bridge = createSyncBridge("app");

/** The key an app sync runs under: the same app id on two servers is two apps. */
export function appSyncKey(accountId: string, appId: string): string {
  return `${accountId}|${appId}`;
}

/** Syncs one app: its channels with their health, its builds, its stats. */
export const provideAppSync = bridge.provide;
export const syncApp = bridge.run;
export const appSyncState = bridge.state;
