import { settleJob } from "@capuchoo/core";
import { requireApp } from "../access/app-access";
import type { Principal } from "../auth/principal";
import type { Build } from "../db/schema";
import type { Deps } from "../http/context";
import { notFound } from "../lib/errors";
import { listBuildJobs } from "../repositories/build-jobs";
import {
  findBuild,
  findRunStates,
  listBuildEvents,
  listChildBuilds,
  listPublishedReleases,
  type BuildSummary,
  type RunStateRow,
} from "../repositories/builds";
import { serializeBuild, serializeJob } from "./build-feed";
import { deployOutcome, endUnreported } from "./deploy-outcome";
import { refreshUnsettledRun } from "./run-refresh";

/** The deploys of a run, each as it ended even when it never said so. */
async function settledDeploys<T extends BuildSummary>(
  deps: Deps,
  deploys: readonly T[],
  run: RunStateRow,
): Promise<T[]> {
  const releases = await listPublishedReleases(
    deps.db,
    deploys.filter(endUnreported).map((deploy) => deploy.id),
  );
  return deploys.map((deploy) => deployOutcome(deploy, run, releases.get(deploy.id)));
}

/** A deploy opened on its own reads as it does inside its run. */
async function asInItsRun(deps: Deps, build: Build): Promise<Build> {
  if (!build.parent_id || !endUnreported(build)) return build;
  const run = (await findRunStates(deps.db, [build.parent_id])).get(build.parent_id);
  if (!run) return build;
  const [settled] = await settledDeploys(deps, [build], run);
  return settled ?? build;
}

/**
 * A build with everything the detail view draws: its events, jobs, plan and child deploys. What
 * never reported its end is settled against the run here, on the way out, and what is stored stays
 * as it was reported.
 */
export async function buildDetail(deps: Deps, who: Principal, buildId: string) {
  const build = await findBuild(deps.db, buildId);
  if (!build) throw notFound("Build");
  await requireApp(deps.db, who, build.app_id, "viewer", "Reading a build");
  const isRun = build.kind === "pipeline";
  const [events, jobs, stored] = await Promise.all([
    listBuildEvents(deps.db, build.id),
    isRun ? listBuildJobs(deps.db, build.id) : Promise.resolve([]),
    isRun ? listChildBuilds(deps.db, build.id) : Promise.resolve([]),
  ]);
  const [children, childEvents, shown] = await Promise.all([
    settledDeploys(deps, stored, build),
    Promise.all(stored.map((child) => listBuildEvents(deps.db, child.id))),
    asInItsRun(deps, build),
  ]);
  if (isRun) refreshUnsettledRun(deps, build);
  return {
    ...serializeBuild(shown, { withPlan: true }),
    events,
    jobs: jobs.map((job) => settleJob(serializeJob(job), build)),
    children: children.map((child, index) => ({ ...child, events: childEvents[index] ?? [] })),
  };
}
