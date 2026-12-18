import { createSyncBridge } from "./syncBridge";

const bridge = createSyncBridge("insights");

/**
 * Syncs what recording saw in one app - stats, errors, the latest sessions and reports. Keyed like
 * the app sync, `accountId|appId`, so pull-to-refresh on any insight screen runs the same sync.
 */
export const provideInsightSync = bridge.provide;
export const syncInsights = bridge.run;
export const insightSyncState = bridge.state;
