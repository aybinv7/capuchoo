import {
  deploySteps,
  isTerminalBuildStatus,
  latestAttempts,
  settleDeploy,
  settleJob,
  unreportedJobs,
  type DeployStep,
  type PipelinePlanJob,
  type RunState,
} from "@capuchoo/core";
import type { ServerBuildChild, ServerBuildJob } from "@/shared/api/builds.types";
import type { BuildDetailDocument } from "./builds.mappers";
import type { Build } from "./builds.repository";

export interface RunDeploy extends ServerBuildChild {
  steps: DeployStep[];
}

/** What a run's page draws: each job, deploy and step once, as it stands. */
export interface RunParts {
  jobs: ServerBuildJob[];
  deploys: RunDeploy[];
  steps: DeployStep[];
}

export interface CurrentStep {
  position: number;
  total: number;
  name: string;
}

/** A job the plan announces and the provider has not reported: it waits for the ones it needs. */
function plannedRow(job: PipelinePlanJob): ServerBuildJob {
  return {
    id: `plan:${job.key}`,
    name: job.name.includes("${{") ? job.key : job.name,
    plan_key: job.key,
    stage: job.stage,
    status: "pending",
    attempt: 1,
    url: null,
    steps: [],
    started_at: null,
    finished_at: null,
    updated_at: "",
  };
}

/**
 * Reads a stored detail beside its run. The server settles what never reported its end, and this
 * settles it again, for a detail kept on the phone since before and for a server that does not.
 */
export function runParts(
  run: Pick<Build, "status" | "finished_at">,
  document: BuildDetailDocument,
): RunParts {
  const latest = latestAttempts(document.jobs);
  const state: RunState = {
    status: run.status,
    finished_at: run.finished_at,
    run_attempt: Math.max(0, ...latest.map((job) => job.attempt)),
  };
  const coming = isTerminalBuildStatus(run.status)
    ? []
    : unreportedJobs(document.plan, latest).map(plannedRow);
  return {
    jobs: [...latest.map((job) => settleJob(job, state)), ...coming],
    deploys: document.children.map((child) => {
      const deploy = settleDeploy(child, state);
      return { ...deploy, steps: deploySteps(child.events, deploy.status) };
    }),
    steps: deploySteps(document.events, run.status),
  };
}

/** The step a running job is on; null before its first, and for a job that is not running. */
export function currentStep(job: Pick<ServerBuildJob, "status" | "steps">): CurrentStep | null {
  if (job.status !== "running") return null;
  const index = job.steps.findIndex((step) => step.status === "running");
  const step = job.steps[index];
  return step ? { position: index + 1, total: job.steps.length, name: step.name } : null;
}
