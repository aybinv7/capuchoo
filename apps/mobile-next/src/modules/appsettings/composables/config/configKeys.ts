/** The query keys of an app's settings; everything under `root` is read again after a change. */
export const configKeys = {
  root: (accountId: string, appId: string) => ["app-settings:config", accountId, appId] as const,
  list: (accountId: string, appId: string) =>
    [...configKeys.root(accountId, appId), "list"] as const,
  history: (accountId: string, appId: string, key: string) =>
    [...configKeys.root(accountId, appId), "history", key] as const,
};
