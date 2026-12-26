import { isTerminalBuildStatus, settleDeploy, type RunState } from "@capuchoo/core";
import type { BuildSummary, PublishedRelease } from "../repositories/builds";

export const DEPLOY_TIMED_OUT = "No progress reported before the timeout";

/** True while how a deploy ended is not known: it is open, or the server only stopped waiting. */
export const endUnreported = (deploy: Pick<BuildSummary, "status" | "error">): boolean =>
  !isTerminalBuildStatus(deploy.status) ||
  (deploy.status === "failed" && deploy.error === DEPLOY_TIMED_OUT);

/**
 * How a deploy ended when its own last report is missing, from what the server does know: the
 * release it published, which proves it got through, else how its run ended. Returned as it is
 * when it reported its end, or while it may still.
 */
export function deployOutcome<T extends BuildSummary>(
  deploy: T,
  run: RunState | null,
  release: PublishedRelease | undefined,
): T {
  if (!endUnreported(deploy)) return deploy;
  const timedOut = isTerminalBuildStatus(deploy.status);
  const open: T = timedOut
    ? { ...deploy, status: "running", error: null, finished_at: null }
    : deploy;
  const settled = run ? settleDeploy(open, run) : open;
  if (settled === open && !timedOut) return deploy;
  if (release)
    return {
      ...open,
      status: "succeeded",
      bundle_id: open.bundle_id ?? release.bundle_id,
      native_id: open.native_id ?? release.native_id,
      finished_at: release.created_at,
    };
  return settled === open ? deploy : settled;
}
