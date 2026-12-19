import { createSyncQuery } from "./syncQuery";

/** Syncs one account: who it is, its organizations and the apps it reaches. */
export const accountSync = createSyncQuery<[accountId: string]>("account", 60_000);
