import { isTerminalBuildStatus } from "@capuchoo/core";
import type { ServerBuildDetail } from "@/shared/api/builds.types";
import type { Build } from "@/domains/builds/builds.repository";

const SYNC_EVERY_MS = 15_000;

interface RunApi {
  detail: (signal: AbortSignal) => Promise<ServerBuildDetail>;
  sync: (signal: AbortSignal) => Promise<ServerBuildDetail>;
}

type ReadRun = Pick<Build, "kind" | "status" | "source">;

const followsProvider = (run: ReadRun): boolean =>
  run.kind === "pipeline" &&
  !isTerminalBuildStatus(run.status) &&
  (run.source === "github" || run.source === "gitlab");

/**
 * Reads a run for its page. GitHub announces a job when it starts and when it ends, and nothing
 * between, so which step a job is on is only known by having the server ask: every 15 s while the
 * run is under way. A refresh the server refuses, as when another viewer has just had one, reads
 * what the server holds instead.
 */
export function createRunReader(api: RunApi, now: () => number = Date.now) {
  let syncedAt = Number.NEGATIVE_INFINITY;
  return async (run: ReadRun | null, signal: AbortSignal): Promise<ServerBuildDetail> => {
    if (run && followsProvider(run) && now() - syncedAt >= SYNC_EVERY_MS) {
      syncedAt = now();
      try {
        return await api.sync(signal);
      } catch (cause) {
        if (signal.aborted) throw cause;
      }
    }
    return api.detail(signal);
  };
}
