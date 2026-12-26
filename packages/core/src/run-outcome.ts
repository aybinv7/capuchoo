import {
  isTerminalBuildStatus,
  isTerminalJobStatus,
  type BuildStatus,
  type JobStatus,
  type PipelineStep,
} from "./pipeline.js";

type Instant = string | Date | null;

/** What is known of the run a job or a deploy belongs to. */
export interface RunState {
  status: BuildStatus;
  finished_at: Instant;
  run_attempt?: number | null;
}

const isOver = (status: JobStatus): boolean => isTerminalJobStatus(status);

/**
 * How something that was running when its end was lost reads, given how the thing it is part of
 * ended. Reports get lost - a webhook missed during a restart, a runner that died - and what they
 * would have said cannot be guessed, so only a success is carried down: the whole does not succeed
 * over a part still going. Under a failure or a cancellation the part reads as cancelled, never as
 * succeeded and never as the one that failed.
 */
export const lostEnd = (whole: JobStatus): "succeeded" | "cancelled" =>
  whole === "succeeded" ? "succeeded" : "cancelled";

/**
 * What a status that never reached its end reads as once the whole is over: `lostEnd` for what was
 * running, skipped for what had not started. `waiting` is kept, since a finished GitLab pipeline
 * does hold manual jobs nobody has started.
 */
export function settledStatus(status: JobStatus, whole: JobStatus): JobStatus {
  if (isOver(status) || status === "waiting" || !isOver(whole)) return status;
  return status === "running" ? lostEnd(whole) : "skipped";
}

const time = (value: Instant): number => (value === null ? Number.NaN : new Date(value).getTime());

/**
 * How the run ended for one of its parts, or null while that part may still report. A part of an
 * earlier attempt is over whatever the run does now. A part that started after the run finished
 * belongs to a retry the provider did not number, as GitLab's, and is left alone.
 */
function outcomeFor(
  part: { started_at: Instant; attempt: number | null },
  run: RunState,
): BuildStatus | null {
  if (part.attempt !== null && part.attempt < (run.run_attempt ?? 0)) return "cancelled";
  if (!isTerminalBuildStatus(run.status)) return null;
  return time(part.started_at) > time(run.finished_at) ? null : run.status;
}

/** A step left running in a job that ended; a step that never started stays `pending`. */
function settleSteps(steps: PipelineStep[], job: JobStatus): PipelineStep[] {
  if (!isOver(job) || !steps.some((step) => step.status === "running")) return steps;
  return steps.map((step) =>
    step.status === "running" ? { ...step, status: settledStatus(step.status, job) } : step,
  );
}

/**
 * A job as it reads beside its run: a finished run has no running job, and a finished job has no
 * running step. Returns the same object when there is nothing to settle.
 */
export function settleJob<
  T extends { status: JobStatus; attempt: number; started_at: Instant; steps: PipelineStep[] },
>(job: T, run: RunState): T {
  const outcome = outcomeFor(job, run);
  const status = outcome ? settledStatus(job.status, outcome) : job.status;
  const steps = settleSteps(job.steps, status);
  return status === job.status && steps === job.steps ? job : { ...job, status, steps };
}

/** A deploy as it reads beside the run it was part of, by the same rule as its jobs. */
export function settleDeploy<
  T extends { status: BuildStatus; started_at: Instant; run_attempt?: number | null },
>(deploy: T, run: RunState): T {
  if (isTerminalBuildStatus(deploy.status)) return deploy;
  const outcome = outcomeFor(
    { started_at: deploy.started_at, attempt: deploy.run_attempt ?? null },
    run,
  );
  return outcome ? { ...deploy, status: lostEnd(outcome) } : deploy;
}
