import { expect, test, vi } from "vite-plus/test";
import type { JobStatus } from "@capuchoo/core";
import { createSSRApp, ref, type Component } from "vue";
import { renderToString } from "vue/server-renderer";
import type { BuildDetailDocument } from "../src/domains/builds/builds.mappers.js";
import { runParts } from "../src/domains/builds/runParts.js";

const t = (key: string) => key;
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t, locale: ref("en") }) }));
vi.mock("@cavulsqa/m3e-vue", () => ({ vRipple: {}, useReducedMotion: () => ref(false) }));

const { default: RunDeploys } = await import("../src/modules/releases/components/RunDeploys.vue");
const { default: RunJobs } = await import("../src/modules/releases/components/RunJobs.vue");
const { default: RunSteps } = await import("../src/modules/releases/components/RunSteps.vue");

const AT = "2026-12-22T10:00:00.000Z";
const STEPS = ["resolve", "web", "bundle", "upload"];

const event = (step: string, status: "running" | "succeeded") => ({
  id: `${step}-${status}`,
  step,
  status,
  message: status === "running" ? `Doing ${step}` : null,
  created_at: AT,
});
const FINISHED_LOG = STEPS.flatMap((step) => [event(step, "running"), event(step, "succeeded")]);

const document = (parts: Partial<BuildDetailDocument>): BuildDetailDocument => ({
  jobs: [],
  events: [],
  children: [],
  plan: null,
  ...parts,
});

async function render(component: Component, props: Record<string, unknown>) {
  const app = createSSRApp(component, props);
  app.directive("ripple", {});
  const html = await renderToString(app);
  const count = (status: string) => html.split(`runs.status.${status}"`).length - 1;
  return { html, count, turning: html.split("run-status__spin").length - 1 };
}

test("nothing turns in a deploy that finished, and each step is there once", async () => {
  const { steps } = runParts(
    { status: "succeeded", finished_at: AT },
    document({ events: FINISHED_LOG }),
  );
  const shown = await render(RunSteps, { steps });
  expect(shown.turning).toBe(0);
  expect(shown.count("succeeded")).toBe(STEPS.length);
});

test("a deploy under way opens on its steps, with one of them turning", async () => {
  const { deploys } = runParts(
    { status: "running", finished_at: null },
    document({
      children: [
        {
          id: "c1",
          kind: "ota",
          status: "running",
          started_at: AT,
          events: FINISHED_LOG.slice(0, 5),
        },
      ] as unknown as BuildDetailDocument["children"],
    }),
  );
  const shown = await render(RunDeploys, { deploys });
  expect(shown.count("succeeded")).toBe(2);
  expect(shown.turning).toBe(2);
});

test("a running job names the step it is on", async () => {
  const step = (number: number, name: string, status: JobStatus) => ({
    number,
    name,
    status,
    started_at: null,
    completed_at: null,
  });
  const job = {
    id: "j1",
    name: "publish",
    plan_key: null,
    stage: null,
    status: "running" as const,
    attempt: 1,
    url: null,
    steps: [step(1, "Set up", "succeeded"), step(2, "Publish the bundle", "running")],
    started_at: AT,
    finished_at: null,
    updated_at: AT,
  };
  const shown = async (status: "running" | "failed") => {
    const { jobs } = runParts(
      { status, finished_at: status === "failed" ? AT : null },
      document({ jobs: [job] }),
    );
    return render(RunJobs, { jobs, now: Date.parse(AT) + 5_000 });
  };
  const live = await shown("running");
  expect(live.html).toContain("2/2");
  expect(live.html).toContain("Publish the bundle");
  const over = await shown("failed");
  expect(over.turning).toBe(0);
  expect(over.html).not.toContain("2/2");
  expect(over.count("cancelled")).toBe(1);
});
