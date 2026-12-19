import { QueryClient } from "@tanstack/vue-query";
import { retryDelay, shouldRetry } from "./retry";

/**
 * The one client behind every server call the app schedules. SQLite is what screens read, so a
 * query here is a sync - it fetches, writes the rows, and holds only when it last succeeded - and
 * this client decides when to run it: once per key at a time, again when stale and the phone comes
 * back to the foreground or back online, retried only when the failure could go the other way.
 *
 * Both queries and mutations use `networkMode: "always"`. The default parks a call while the phone
 * reports offline, which leaves a pull-to-refresh spinning and, worse, sends a delivery to a
 * production channel whenever the network returns, long after the person stopped expecting it.
 * Failing at once with "offline" is the honest answer; reconnecting refetches what is watched.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: "always",
      retry: shouldRetry,
      retryDelay,
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
    },
    mutations: {
      networkMode: "always",
      retry: false,
    },
  },
});

/** Forgets every query made as an account, once it is signed out of. */
export function forgetAccountQueries(accountId: string): void {
  queryClient.removeQueries({ predicate: (query) => query.queryKey.includes(accountId) });
}
