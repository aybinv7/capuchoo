import { createSyncQuery } from "./syncQuery";

/** Syncs one app - its channels with their health, its builds, its stats - by account and app id. */
export const appSync = createSyncQuery<[accountId: string, appId: string]>("app", 30_000);
