import { createSyncBridge } from "./syncBridge";

const bridge = createSyncBridge("inbox");

/** Syncs one account's inbox: the latest page of its notifications. Keyed by account id. */
export const provideInboxSync = bridge.provide;
export const syncInbox = bridge.run;
export const inboxSyncState = bridge.state;
