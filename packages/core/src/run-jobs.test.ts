import { describe, expect, it } from "vite-plus/test";
import type { PipelinePlan, PipelinePlanJob } from "./pipeline.js";
import { latestAttempts, unreportedJobs } from "./run-jobs.js";

const planned = (key: string, needs: string[] = [], name = key): PipelinePlanJob => ({
  key,
  name,
  needs,
  stage: null,
  gated: false,
  condition: null,
});

const plan: PipelinePlan = {
  provider: "github",
  source: null,
  stages: [],
  jobs: [
    planned("mark", ["publish"]),
    planned("publish", ["ci"]),
    planned("plan"),
    planned("ci", ["plan"], "CI"),
  ],
};

const reported = (name: string, attempt = 1, plan_key: string | null = null) => ({
  id: `${name}#${attempt}`,
  name,
  plan_key,
  attempt,
  updated_at: "2026-12-26T07:50:00.000Z",
});

describe("latestAttempts", () => {
  it("keeps one row per job when a run was run again", () => {
    const jobs = [
      reported("plan"),
      reported("publish"),
      reported("publish", 2),
      reported("plan", 2),
    ];
    expect(latestAttempts(jobs).map((job) => job.id)).toEqual(["plan#2", "publish#2"]);
  });
});

describe("unreportedJobs", () => {
  it("lists what is still to come, in the order it can start", () => {
    const jobs = [reported("plan"), reported("CI / Check")];
    expect(unreportedJobs(plan, jobs).map((job) => job.key)).toEqual(["publish", "mark"]);
  });

  it("has nothing to add without a plan or once every job was reported", () => {
    expect(unreportedJobs(null, [reported("plan")])).toEqual([]);
    const all = ["plan", "CI / Check", "publish", "mark"].map((name) => reported(name));
    expect(unreportedJobs(plan, all)).toEqual([]);
  });
});
