const EXIT_CODES = { SIGINT: 130, SIGTERM: 143 } as const;

type Signal = keyof typeof EXIT_CODES;

/** The part of `process` this needs, so tests can stand in for it. */
export interface SignalHost {
  once(signal: Signal, listener: () => void): unknown;
  off(signal: Signal, listener: () => void): unknown;
  exit(code: number): void;
}

export class InterruptedError extends Error {
  constructor() {
    super("Interrupted");
    this.name = "InterruptedError";
  }
}

export interface Interruption {
  /** Aborted, with an `InterruptedError`, the moment the process is told to stop. */
  signal: AbortSignal;
  /** Stops listening. */
  release: () => void;
}

/**
 * Runs `report` when the process is told to stop - Ctrl+C, or a cancelled CI job - then exits as
 * the signal would have. Only the first signal is caught, so a second one ends it at once. The
 * work under way goes on while the report is sent, so whatever must not happen any more, such as
 * publishing, has to watch `signal`.
 */
export function onInterruption(
  report: () => Promise<void>,
  host: SignalHost = process,
): Interruption {
  const controller = new AbortController();
  const stop = (signal: Signal) => {
    release();
    controller.abort(new InterruptedError());
    const exit = () => host.exit(EXIT_CODES[signal]);
    void report().then(exit, exit);
  };
  const interrupted = () => stop("SIGINT");
  const terminated = () => stop("SIGTERM");
  const release = () => {
    host.off("SIGINT", interrupted);
    host.off("SIGTERM", terminated);
  };
  host.once("SIGINT", interrupted);
  host.once("SIGTERM", terminated);
  return { signal: controller.signal, release };
}
