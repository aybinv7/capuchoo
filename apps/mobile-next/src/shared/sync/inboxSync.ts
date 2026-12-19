import { createSyncQuery } from "./syncQuery";

/** Syncs one account's inbox: the latest page of its notifications. */
export const inboxSync = createSyncQuery<[accountId: string]>("inbox", 30_000);
