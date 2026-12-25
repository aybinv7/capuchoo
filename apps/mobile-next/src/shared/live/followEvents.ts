import { ApiError } from "@/shared/api/errors";
import type { ServerEvent, ServerEventPage } from "@/shared/api/events";
import { retryDelay } from "@/shared/query/retry";
import { pause } from "@/shared/utils/async/pause";

const WAIT_S = 25;
const MIN_ROUND_MS = 1_000;

export interface EventFeed {
  poll: (after: string | null, waitSeconds: number) => Promise<ServerEventPage>;
  /** Where the feed got to. Kept by the caller, so a feed that is resumed misses nothing. */
  cursor: { value: string | null };
  signal: AbortSignal;
  /** The feed just began, or events were missed: anything may have moved. */
  onReset: () => void;
  onEvents: (events: readonly ServerEvent[]) => void;
}

/** A server that restarted counts from zero again, so a cursor that went back missed events. */
function restarted(before: string, after: string): boolean {
  return Number(after) < Number(before);
}

/**
 * Follows an app's events by asking the server to answer when something happens, over and over,
 * until `signal` aborts. A lost connection is retried with a growing delay; a refusal - signed out,
 * no access, a server too old to have the route - ends the feed by throwing. Rounds never start
 * less than a second apart, so a burst of events, or a proxy that answers early, cannot turn it
 * into a loop.
 */
export async function followEvents(feed: EventFeed): Promise<void> {
  const { cursor, signal } = feed;
  let waitSeconds = 0;
  let failures = 0;

  while (!signal.aborted) {
    const startedAt = Date.now();
    try {
      const before = cursor.value;
      const page = await feed.poll(before, waitSeconds);
      if (signal.aborted) return;
      cursor.value = page.cursor;
      waitSeconds = WAIT_S;
      failures = 0;
      if (before === null || page.reset || restarted(before, page.cursor)) feed.onReset();
      else if (page.events.length > 0) feed.onEvents(page.events);
      await pause(before === null ? 0 : MIN_ROUND_MS - (Date.now() - startedAt), signal);
    } catch (error) {
      if (signal.aborted) return;
      if (!(error instanceof ApiError) || !error.transient) throw error;
      waitSeconds = 0;
      await pause(retryDelay(failures, error), signal);
      failures += 1;
    }
  }
}
