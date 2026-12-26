import type { DeployStep } from "@capuchoo/core";
import { describe, expect, it } from "vite-plus/test";
import { buildJob } from "@/shared/testing/fixtures";
import { currentDeployStep } from "./deploy-steps";
import { durationSeconds, jobCaption } from "./job-status";

const step = (
  number: number,
  name: string,
  status: "succeeded" | "running" | "failed" | "pending",
) => ({
  number,
  name,
  status,
  started_at: null,
  completed_at: null,
});

describe("jobCaption", () => {
  const node = { gated: false, condition: null, job: null } as const;

  it("explains a job that has not started", () => {
    expect(jobCaption({ ...node, status: "pending" })).toBe("Not started");
    expect(jobCaption({ ...node, status: "pending", gated: true })).toBe(
      "Not started · may need approval",
    );
    expect(jobCaption({ ...node, status: "waiting", gated: true })).toBe("Waiting for approval");
  });

  it("names the running step and the failing one", () => {
    const steps = [
      step(1, "Checkout", "succeeded"),
      step(2, "Test", "running"),
      step(3, "Deploy", "pending"),
    ];
    expect(jobCaption({ ...node, status: "running", job: buildJob({ steps }) })).toBe("2/3 · Test");
    const failed = [step(1, "Checkout", "succeeded"), step(2, "Test", "failed")];
    expect(jobCaption({ ...node, status: "failed", job: buildJob({ steps: failed }) })).toBe(
      "Failed at Test",
    );
  });

  it("says where a queued job waits", () => {
    expect(
      jobCaption({ ...node, status: "queued", job: buildJob({ runner: "ubuntu-latest" }) }),
    ).toBe("Queued on ubuntu-latest");
  });
});

describe("durationSeconds", () => {
  it("is null until both ends exist", () => {
    expect(durationSeconds("2026-09-01T00:00:00Z", null)).toBeNull();
    expect(durationSeconds("2026-09-01T00:00:00Z", "2026-09-01T00:01:05Z")).toBe(65);
  });
});

describe("currentDeployStep", () => {
  const steps = (...statuses: Array<[string, DeployStep["status"]]>): DeployStep[] =>
    statuses.map(([name, status]) => ({
      step: name,
      status,
      message: null,
      started_at: "2026-09-01T00:00:00.000Z",
      ended_at: null,
    }));

  it("names the failing step, else the one running, else the last", () => {
    expect(currentDeployStep(steps(["bundle", "failed"], ["upload", "skipped"]))?.step).toBe(
      "bundle",
    );
    expect(currentDeployStep(steps(["web", "running"], ["custom", "succeeded"]))?.step).toBe("web");
    expect(currentDeployStep(steps(["web", "succeeded"], ["upload", "succeeded"]))?.step).toBe(
      "upload",
    );
    expect(currentDeployStep([])).toBeNull();
  });
});
