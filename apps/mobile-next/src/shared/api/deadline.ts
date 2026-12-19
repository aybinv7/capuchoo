export interface Deadline {
  signal: AbortSignal;
  /** Whether the deadline, rather than the caller, is what ended the request. */
  expired: () => boolean;
  clear: () => void;
}

/**
 * The caller's signal joined with a timer. Built by hand rather than with `AbortSignal.any`, which
 * an Android System WebView older than 116 does not have, and so the two endings stay apart: a
 * caller that gave up is not a server that never answered.
 */
export function deadline(ms: number, caller?: AbortSignal): Deadline {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException("deadline", "TimeoutError"));
  }, ms);
  const forward = () => controller.abort(caller?.reason);

  if (caller?.aborted) forward();
  else caller?.addEventListener("abort", forward, { once: true });

  return {
    signal: controller.signal,
    expired: () => timedOut,
    clear: () => {
      clearTimeout(timer);
      caller?.removeEventListener("abort", forward);
    },
  };
}
