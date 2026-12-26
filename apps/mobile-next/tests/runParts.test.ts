import { describe, expect, test } from "vite-plus/test";
import type { JobStatus, PipelinePlan } from "@capuchoo/core";
import { parseBuildDetail, toBuildDetail } from "../src/domains/builds/builds.mappers.js";
import { currentStep, runParts } from "../src/domains/builds/runParts.js";
import { partMs } from "../src/modules/releases/components/runStatus.js";
import type {
  ServerBuildChild,
  ServerBuildEvent,
  ServerBuildJob,
} from "../src/shared/api/builds.types.js";

const STARTED = "2026-12-22T10:00:00.000Z";
const FINISHED = "2026-12-22T10:10:00.000Z";

type RunStatus = Parameters<typeof runParts>[0]["status"];
const run = (status: RunStatus) => ({
  status,
  finished_at: status === "running" ? null : FINISHED,
});

const document = (parts: Partial<NonNullable<ReturnType<typeof parseBuildDetail>>>) => ({
  jobs: [],
  events: [],
  children: [],
  plan: null,
  ...parts,
});

const event = (step: string, status: ServerBuildEvent["status"], second: number) => ({
  id: `${step}-${status}`,
  step,
  status,
  message: null,
  created_at: `2026-12-22T10:01:${String(second).padStart(2, "0")}.000Z`,
});

const DEPLOY_LOG = [
  event("web", "running", 1),
  event("web", "succeeded", 2),
  event("sign", "running", 3),
  event("sign", "skipped", 4),
  event("upload", "running", 5),
  event("upload", "succeeded", 6),
];

const job = (name: string, status: JobStatus, extra: Partial<ServerBuildJob> = {}) =>
  ({
    id: `${name}#${extra.attempt ?? 1}`,
    name,
    plan_key: null,
    stage: null,
    status,
    attempt: 1,
    url: null,
    steps: [],
    started_at: STARTED,
    finished_at: null,
    updated_at: STARTED,
    ...extra,
  }) satisfies ServerBuildJob;

const step = (number: number, status: JobStatus) => ({
  number,
  name: `step ${number}`,
  status,
  started_at: null,
  completed_at: null,
});

const child = (status: ServerBuildChild["status"], events = DEPLOY_LOG) =>
  ({ id: "c1", kind: "ota", status, started_at: STARTED, events }) as ServerBuildChild;

const read = (entries: Array<{ step: string; status: string }>) =>
  entries.map((entry) => [entry.step, entry.status]);

describe("the steps of a deploy", () => {
  test("a finished deploy has no step still running", () => {
    const parts = runParts(run("succeeded"), document({ children: [child("succeeded")] }));
    expect(read(parts.deploys[0]!.steps)).toEqual([
      ["web", "succeeded"],
      ["sign", "skipped"],
      ["upload", "succeeded"],
    ]);
  });

  test("a deploy under way has exactly one", () => {
    const parts = runParts(
      run("running"),
      document({ children: [child("running", DEPLOY_LOG.slice(0, 5))] }),
    );
    expect(read(parts.deploys[0]!.steps)).toEqual([
      ["web", "succeeded"],
      ["sign", "skipped"],
      ["upload", "running"],
    ]);
  });

  test("a deploy opened on its own reads the same", () => {
    expect(read(runParts(run("succeeded"), document({ events: DEPLOY_LOG })).steps)).toEqual([
      ["web", "succeeded"],
      ["sign", "skipped"],
      ["upload", "succeeded"],
    ]);
  });

  test("one cut short in a failed run is cancelled, never succeeded", () => {
    const parts = runParts(
      run("failed"),
      document({ children: [child("running", DEPLOY_LOG.slice(0, 5))] }),
    );
    expect(parts.deploys[0]!.status).toBe("cancelled");
    expect(parts.deploys[0]!.steps.at(-1)?.status).toBe("cancelled");
  });
});

describe("the jobs of a run", () => {
  const shown = (parts: ReturnType<typeof runParts>) =>
    parts.jobs.map((entry) => [entry.name, entry.status]);

  test("a finished run has none running, and says so without inventing a success", () => {
    const jobs = [
      job("build", "succeeded"),
      job("publish", "running", { steps: [step(1, "succeeded"), step(2, "running")] }),
      job("notify", "queued", { started_at: null }),
    ];
    const failed = runParts(run("failed"), document({ jobs }));
    expect(shown(failed)).toEqual([
      ["build", "succeeded"],
      ["publish", "cancelled"],
      ["notify", "skipped"],
    ]);
    expect(failed.jobs[1]!.steps.map((entry) => entry.status)).toEqual(["succeeded", "cancelled"]);
    expect(shown(runParts(run("succeeded"), document({ jobs })))[1]).toEqual([
      "publish",
      "succeeded",
    ]);
  });

  test("a run that was run again shows each job once, by its last attempt", () => {
    const jobs = [
      job("build", "succeeded"),
      job("publish", "failed"),
      job("publish", "succeeded", { attempt: 2 }),
    ];
    expect(shown(runParts(run("succeeded"), document({ jobs })))).toEqual([
      ["build", "succeeded"],
      ["publish", "succeeded"],
    ]);
  });

  const plan: PipelinePlan = {
    provider: "github",
    source: null,
    stages: [],
    jobs: [
      { key: "plan", needs: [] as string[], name: "plan" },
      { key: "ci", needs: ["plan"], name: "CI" },
      { key: "publish", needs: ["ci"], name: "Publish ${{ matrix.app }}" },
    ].map((entry) => ({ ...entry, stage: null, gated: false, condition: null })),
  };

  test("jobs still to come are pending while it runs, and not listed once it is over", () => {
    const jobs = [job("plan", "succeeded"), job("CI / Check", "running")];
    expect(shown(runParts(run("running"), document({ jobs, plan })))).toEqual([
      ["plan", "succeeded"],
      ["CI / Check", "running"],
      ["publish", "pending"],
    ]);
    expect(runParts(run("cancelled"), document({ jobs, plan })).jobs).toHaveLength(2);
  });

  test("the current step is the one running, counted among the job's steps", () => {
    const steps = [step(1, "succeeded"), step(2, "running"), step(5, "pending")];
    expect(currentStep(job("build", "running", { steps }))).toEqual({
      position: 2,
      total: 3,
      name: "step 2",
    });
    expect(currentStep(job("build", "queued", { steps }))).toBeNull();
    expect(currentStep(job("build", "running"))).toBeNull();
  });
});

test("the plan is kept with the stored detail, and one stored without it still reads", () => {
  const plan = {
    provider: "github",
    source: null,
    stages: [],
    jobs: [{ key: "a", name: "a", needs: [], stage: null, gated: false, condition: null }],
  } satisfies PipelinePlan;
  const row = toBuildDetail("account", {
    ...({ id: "b1", kind: "pipeline", status: "running" } as Parameters<typeof toBuildDetail>[1]),
    jobs: [],
    events: [],
    children: [],
    plan,
  });
  expect(parseBuildDetail(row.detail)?.plan).toEqual(plan);
  expect(parseBuildDetail('{"jobs":[],"events":[],"children":[]}')?.plan).toBeNull();
});

test("a part that ended without saying when shows no time, rather than one that keeps growing", () => {
  const now = Date.parse(FINISHED);
  expect(partMs({ status: "cancelled", start: STARTED, end: null }, now)).toBeNull();
  expect(partMs({ status: "running", start: STARTED, end: null }, now)).toBe(600_000);
  expect(partMs({ status: "succeeded", start: STARTED, end: FINISHED }, now)).toBe(600_000);
  expect(partMs({ status: "pending", start: null, end: null }, now)).toBeNull();
});
