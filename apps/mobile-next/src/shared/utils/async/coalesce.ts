import { pause } from "./pause";

/**
 * Runs `task` for a burst of requests as few times as possible without missing one: the first runs
 * at once, and any that arrive while it runs, or within `gapMs` of its end, share one more run
 * after it. A run never starts before the request it answers, so its result always includes what
 * the request was about. Aborting `signal` ends it.
 */
export function coalesce(
  task: () => Promise<void>,
  gapMs: number,
  signal: AbortSignal,
  onError: (error: unknown) => void,
): () => void {
  let running = false;
  let again = false;

  async function drain(): Promise<void> {
    running = true;
    do {
      again = false;
      try {
        await task();
      } catch (error) {
        onError(error);
      }
      await pause(gapMs, signal);
    } while (again && !signal.aborted);
    running = false;
  }

  return () => {
    if (signal.aborted) return;
    if (running) again = true;
    else void drain();
  };
}
