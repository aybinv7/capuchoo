import type { Deps } from "../http/context";
import {
  closeOpenBuild,
  findRunStates,
  listOpenDeploys,
  listPublishedReleases,
} from "../repositories/builds";
import { publishBuild } from "./build-feed";
import { DEPLOY_TIMED_OUT, deployOutcome } from "./deploy-outcome";

/**
 * Closes the deploys that have been open since before `openedBefore`: a CLI that was killed, or
 * whose last report was lost, never says so. Each closes as what is known of it, and as failed
 * only when nothing is. Every deploy counts, not only local ones: one inside a CI job reports
 * `source = github | gitlab` and used to stay open for ever when its runner died.
 */
export async function closeStaleDeploys(deps: Deps, openedBefore: Date): Promise<number> {
  const deploys = await listOpenDeploys(deps.db, openedBefore);
  if (deploys.length === 0) return 0;
  const [runs, releases] = await Promise.all([
    findRunStates(
      deps.db,
      deploys.flatMap((deploy) => (deploy.parent_id ? [deploy.parent_id] : [])),
    ),
    listPublishedReleases(
      deps.db,
      deploys.map((deploy) => deploy.id),
    ),
  ]);
  let count = 0;
  for (const deploy of deploys) {
    const run = deploy.parent_id ? (runs.get(deploy.parent_id) ?? null) : null;
    const now = deps.now();
    const outcome = deployOutcome(
      { ...deploy, status: "failed", error: DEPLOY_TIMED_OUT, finished_at: now },
      run,
      releases.get(deploy.id),
    );
    const closed = await closeOpenBuild(deps.db, deploy.id, {
      status: outcome.status,
      error: outcome.error,
      bundle_id: outcome.bundle_id,
      native_id: outcome.native_id,
      finished_at: outcome.finished_at ?? run?.finished_at ?? now,
    });
    if (!closed) continue;
    publishBuild(deps, closed);
    count += 1;
  }
  return count;
}
