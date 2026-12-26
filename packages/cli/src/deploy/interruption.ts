const EXIT_CODES = { SIGINT: 130, SIGTERM: 143 } as const;

type Signal = keyof typeof EXIT_CODES;

/** The part of `process` this needs, so tests can stand in for it. */
export interface SignalHost {
  once(signal: Signal, listener: () => void): unknown;
  off(signal: Signal, listener: () => void): unknown;
  exit(code: number): void;
}

/**
 * Runs `report` when the process is told to stop - Ctrl+C, or a cancelled CI job - then exits as
 * the signal would have. Only the first signal is caught, so a second one ends it at once. The
 * answer stops listening.
 */
export function onInterruption(
  report: () => Promise<void>,
  host: SignalHost = process,
): () => void {
  const stop = (signal: Signal) => {
    release();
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
  return release;
}
