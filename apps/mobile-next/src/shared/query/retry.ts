import { onlineManager } from "@tanstack/vue-query";
import { ApiError } from "@/shared/api/errors";

/** Retries after the first failure; a pull-to-refresh is never held more than a few seconds. */
export const MAX_RETRIES = 2;
const MAX_DELAY_MS = 30_000;

/**
 * Only a failure that could go the other way is asked again: no answer, or the server saying it
 * was briefly unable to. A refusal will be refused again, a bug thrown in a handler is not the
 * network's fault, a call that already waited out its deadline has made the person wait enough, and
 * a phone that knows it is offline fails at once - `refetchOnReconnect` asks again when it is back.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (!(error instanceof ApiError) || !error.transient || error.kind === "timeout") return false;
  if (!onlineManager.isOnline()) return false;
  return failureCount < MAX_RETRIES;
}

/** The server's own `Retry-After` when it gave one; otherwise exponential, with jitter. */
export function retryDelay(failureCount: number, error: unknown, random = Math.random): number {
  if (error instanceof ApiError && error.retryAfterMs !== null)
    return Math.min(error.retryAfterMs, MAX_DELAY_MS);
  const ceiling = Math.min(1000 * 2 ** failureCount, MAX_DELAY_MS);
  return ceiling / 2 + random() * (ceiling / 2);
}
