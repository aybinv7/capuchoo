import { describe, expect, it } from "vite-plus/test";
import type { BuildStatus, JobStatus, PipelineStep } from "./pipeline.js";
import { settleDeploy, settleJob, settledStatus } from "./run-outcome.js";

const STARTED = "2026-12-22T10:00:00.000Z";
const FINISHED = "2026-12-22T10:10:00.000Z";
const LATER = "2026-12-22T11:00:00.000Z";

const run = (status: BuildStatus, extra: { run_attempt?: number } = {}) => ({
  status,
  finished_at: status === "running" || status === "queued" ? null : FINISHED,
  ...extra,
});

const step = (number: number, status: JobStatus): PipelineStep => ({
  number,
  name: `step ${number}`,
  status,
  started_at: null,
  completed_at: null,
});

const job = (
  status: JobStatus,
  steps: PipelineStep[] = [],
  started_at: string | null = STARTED,
) => ({
  status,
  attempt: 1,
  started_at,
  steps,
});

describe("settledStatus", () => {
  it("leaves everything alone while the whole is still going", () => {
    for (const status of ["pending", "queued", "waiting", "running"] as const)
      expect(settledStatus(status, "running")).toBe(status);
  });

  it("carries down a success, and never one under a failure or a cancellation", () => {
    expect(settledStatus("running", "succeeded")).toBe("succeeded");
    expect(settledStatus("running", "failed")).toBe("cancelled");
    expect(settledStatus("running", "cancelled")).toBe("cancelled");
  });

  it("calls what never started skipped, and keeps a job held for a person waiting", () => {
    expect(settledStatus("queued", "succeeded")).toBe("skipped");
    expect(settledStatus("pending", "failed")).toBe("skipped");
    expect(settledStatus("waiting", "succeeded")).toBe("waiting");
  });

  it("never rewrites an end that was reported", () => {
    for (const status of ["succeeded", "failed", "cancelled", "skipped"] as const)
      expect(settledStatus(status, "cancelled")).toBe(status);
  });
});

describe("settleJob", () => {
  it("leaves no job running in a finished run", () => {
    expect(settleJob(job("running"), run("succeeded")).status).toBe("succeeded");
    expect(settleJob(job("running"), run("failed")).status).toBe("cancelled");
    expect(settleJob(job("queued", [], null), run("cancelled")).status).toBe("skipped");
  });

  it("leaves no step running in a finished job, whatever its run does", () => {
    const steps = [step(1, "succeeded"), step(2, "running"), step(3, "pending")];
    const statuses = (value: { steps: PipelineStep[] }) => value.steps.map((entry) => entry.status);
    expect(statuses(settleJob(job("cancelled", steps), run("running")))).toEqual([
      "succeeded",
      "cancelled",
      "pending",
    ]);
    expect(statuses(settleJob(job("running", steps), run("succeeded")))).toEqual([
      "succeeded",
      "succeeded",
      "pending",
    ]);
  });

  it("keeps the same object when there is nothing to settle", () => {
    const going = job("running", [step(1, "running")]);
    expect(settleJob(going, run("running"))).toBe(going);
    const done = job("succeeded", [step(1, "succeeded")]);
    expect(settleJob(done, run("failed"))).toBe(done);
  });

  it("ends a job of an earlier attempt while the run goes again", () => {
    expect(settleJob(job("running"), run("running", { run_attempt: 2 })).status).toBe("cancelled");
    expect(settleJob(job("running"), run("running", { run_attempt: 1 })).status).toBe("running");
  });

  it("leaves a job retried after the run finished running", () => {
    expect(settleJob(job("running", [], LATER), run("failed")).status).toBe("running");
  });

  it("reads database dates as it reads wire dates", () => {
    const stored = { ...job("running"), started_at: new Date(LATER) };
    expect(settleJob(stored, { status: "failed", finished_at: new Date(FINISHED) }).status).toBe(
      "running",
    );
  });
});

describe("settleDeploy", () => {
  const deploy = (status: BuildStatus, run_attempt: number | null = null) => ({
    status,
    started_at: STARTED,
    run_attempt,
  });

  it("ends a deploy with its run, claiming success only from a success", () => {
    expect(settleDeploy(deploy("running"), run("succeeded")).status).toBe("succeeded");
    expect(settleDeploy(deploy("running"), run("failed")).status).toBe("cancelled");
    expect(settleDeploy(deploy("running"), run("cancelled")).status).toBe("cancelled");
    expect(settleDeploy(deploy("failed"), run("succeeded")).status).toBe("failed");
  });

  it("ends the deploy of an earlier attempt, and leaves the current one going", () => {
    const again = run("running", { run_attempt: 2 });
    expect(settleDeploy(deploy("running", 1), again).status).toBe("cancelled");
    expect(settleDeploy(deploy("running", 2), again).status).toBe("running");
    expect(settleDeploy(deploy("running"), again).status).toBe("running");
  });
});
