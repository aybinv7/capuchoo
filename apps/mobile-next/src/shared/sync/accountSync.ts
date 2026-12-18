import { createSyncBridge } from "./syncBridge";

const bridge = createSyncBridge("account");

/** Syncs one account: who it is, its organizations and the apps it reaches. */
export const provideAccountSync = bridge.provide;
export const syncAccount = bridge.run;
export const accountSyncState = bridge.state;
