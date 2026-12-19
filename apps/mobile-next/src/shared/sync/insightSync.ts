import { createSyncQuery } from "./syncQuery";

/**
 * Syncs what recording saw in one app - stats, errors, the latest sessions and reports - keyed like
 * the app sync, so pull-to-refresh on any insight screen runs the same one.
 */
export const insightSync = createSyncQuery<[accountId: string, appId: string]>("insights", 60_000);
