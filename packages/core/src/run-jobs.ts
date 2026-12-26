import { matchPlanJob, planColumns, type PipelinePlan, type PipelinePlanJob } from "./pipeline.js";

interface ReportedJob {
  name: string;
  plan_key: string | null;
}

/** One row per job of a run: the highest attempt wins, then the most recently updated. */
export function latestAttempts<T extends ReportedJob & { attempt: number; updated_at: string }>(
  jobs: readonly T[],
): T[] {
  const latest = new Map<string, T>();
  for (const job of jobs) {
    const id = `${job.plan_key ?? ""}\u0000${job.name}`;
    const current = latest.get(id);
    if (
      !current ||
      job.attempt > current.attempt ||
      (job.attempt === current.attempt && job.updated_at > current.updated_at)
    ) {
      latest.set(id, job);
    }
  }
  return [...latest.values()];
}

/**
 * The planned jobs the provider has not reported yet, in the order they can start. GitHub reports
 * a job only once the ones it needs are done, so until then the plan is all that says it is coming.
 */
export function unreportedJobs(
  plan: PipelinePlan | null,
  jobs: readonly ReportedJob[],
): PipelinePlanJob[] {
  if (!plan) return [];
  const reported = new Set(
    jobs.map((job) => matchPlanJob(plan, { name: job.name, key: job.plan_key })),
  );
  const columns = planColumns(plan);
  return plan.jobs
    .filter((job) => !reported.has(job.key))
    .sort((a, b) => (columns.get(a.key) ?? 0) - (columns.get(b.key) ?? 0));
}
