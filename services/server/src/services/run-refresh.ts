import { isTerminalBuildStatus, settleJob } from "@capuchoo/core";
import type { Build } from "../db/schema";
import { requireGithubLink } from "../github/repository-link";
import { syncGithubRun } from "../github/runs";
import { requireGitlabLink, syncGitlabPipeline } from "../gitlab/runs";
import type { Deps } from "../http/context";
import { listBuildJobs } from "../repositories/build-jobs";
import { serializeJob } from "./build-feed";

const RETRY_MS = 60 * 60 * 1000;

/** Reads a run and its jobs back from the provider that ran it. */
export async function refreshRun(deps: Deps, build: Build): Promise<Build> {
  return build.source === "github"
    ? syncGithubRun(deps, await requireGithubLink(deps, build.app_id), build)
    : syncGitlabPipeline(deps, await requireGitlabLink(deps, build.app_id), build);
}

/**
 * Asks the provider how the jobs of a finished run ended when their own reports never arrived,
 * since a webhook missed during a restart is not sent again. It runs in the background, at most
 * once an hour for a run, and only while a job is still open.
 */
export function refreshUnsettledRun(deps: Deps, build: Build): void {
  if (build.kind !== "pipeline" || !build.external_id || !isTerminalBuildStatus(build.status))
    return;
  if (build.source !== "github" && build.source !== "gitlab") return;
  deps.tasks.run("unsettled run", async () => {
    const jobs = (await listBuildJobs(deps.db, build.id)).map(serializeJob);
    if (jobs.every((job) => settleJob(job, build).status === job.status)) return;
    if (!deps.ci.claim(`unsettled:${build.id}`, deps.now().getTime(), RETRY_MS)) return;
    await refreshRun(deps, build);
  });
}
