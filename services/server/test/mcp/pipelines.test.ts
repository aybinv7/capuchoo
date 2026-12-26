import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { githubAppEnv, githubDelivery, type FakeProvider } from "../fake-provider";
import { fakeGithub, jobPayload, linkedApp, REPO, runPayload } from "../github-fixtures";
import { createTestContext, type TestContext } from "../harness";
import { mcpClient } from "./client";

const APP = "com.acme.app";
const DISPATCH = `POST /repos/${REPO}/actions/workflows/capuchoo.yml/dispatches`;
const RERUN = `POST /repos/${REPO}/actions/runs/555/rerun-failed-jobs`;

let ctx: TestContext;
let github: FakeProvider;
let owner: { id: string; token: string };
let app: { id: string };
let mcp: ReturnType<typeof mcpClient>;

beforeEach(async () => {
  let runs = 9000;
  github = fakeGithub()
    .on(DISPATCH, () => ({
      body: { workflow_run_id: ++runs, html_url: "https://github.test/run" },
    }))
    .on(RERUN, { status: 201, body: {} })
    .on(`POST /repos/${REPO}/actions/runs/555/cancel`, { status: 202, body: {} })
    .on(`GET /repos/${REPO}/branches`, { body: [{ name: "main" }, { name: "dev" }] })
    .on(`GET /repos/${REPO}/tags`, { body: [{ name: "v1.0.0" }] })
    .on(`GET /repos/${REPO}`, { body: { default_branch: "main" } });
  ctx = await createTestContext(githubAppEnv(), github.fetch);
  ({ owner, app } = await linkedApp(ctx));
  mcp = mcpClient(ctx, await ctx.key(owner.id));
});
afterEach(() => ctx.close());

const deliver = (event: string, payload: unknown) =>
  ctx.request("/api/integrations/github/webhook", githubDelivery(event, payload));
const newestRun = async () =>
  (await mcp.call("list_builds", { app: APP })).data.builds[0] as { id: string };

describe("starting a pipeline through MCP", () => {
  const ota = { app: APP, action: "ota", ref: "dev", channel: "dev", reason: "The new button." };

  it("lists what it can run on", async () => {
    expect((await mcp.call("list_refs", { app: APP })).data).toEqual({
      default_branch: "main",
      branches: ["main", "dev"],
      tags: ["v1.0.0"],
    });
  });

  it("starts nothing before it is confirmed, and one run per confirmation", async () => {
    const { data } = await mcp.call("start_pipeline", ota);
    expect(data.preview).toMatchObject({ channel: "dev", environment: "dev", ref: "dev" });
    expect(data.preview.needs_channel_name).toBeNull();
    expect(github.calledWith(DISPATCH)).toHaveLength(0);

    const confirmed = { ...ota, confirmation: data.confirmation };
    const started = await mcp.call("start_pipeline", confirmed);
    expect(started.data).toMatchObject({ done: true, run: { status: "queued" } });
    expect((await mcp.call("start_pipeline", confirmed)).data.reason).toBe("confirmation_mismatch");
    expect(github.calledWith(DISPATCH)).toHaveLength(1);
    expect((await mcp.audited(APP, "ci.run.start"))[0]?.details).toMatchObject({
      channel: "dev",
      via: "mcp",
    });
  });

  it("wants production's name for a run that publishes there", async () => {
    const prod = { ...ota, ref: "main", channel: "prod" };
    const { data } = await mcp.call("start_pipeline", prod);
    expect(data.preview.needs_channel_name).toBe("prod");
    const untyped = await mcp.call("start_pipeline", { ...prod, confirmation: data.confirmation });
    expect(untyped.data.reason).toBe("confirm_channel_name");
    expect(github.calledWith(DISPATCH)).toHaveLength(0);
    expect((await mcp.agree("start_pipeline", prod)).data.done).toBe(true);
  });

  it("wants a channel, refuses an unknown one, and keeps production's role", async () => {
    const { channel: _, ...nowhere } = ota;
    expect((await mcp.call("start_pipeline", nowhere)).error).toBe(true);
    const unknown = await mcp.call("start_pipeline", { ...ota, channel: "nope" });
    expect(unknown.data.reason).toBe("unknown_channel");
    const developer = await ctx.key(owner.id, { appId: app.id, role: "developer" });
    const refused = await mcp.call("start_pipeline", { ...ota, channel: "prod" }, developer);
    expect(refused.data.reason).toBe("forbidden");
  });

  it("rehearses at once, since nothing is published", async () => {
    const check = { app: APP, action: "check", ref: "dev", reason: "Is it green?" };
    expect((await mcp.call("start_pipeline", check)).data.done).toBe(true);
    expect(github.calledWith(DISPATCH)).toHaveLength(1);
  });
});

describe("a pipeline run through MCP", () => {
  const finish = () =>
    deliver("workflow_run", {
      ...runPayload({ status: "completed", conclusion: "failure" }),
      action: "completed",
    });

  it("runs again once confirmed, as production when its channel was never recorded", async () => {
    await deliver("workflow_run", runPayload());
    await finish();
    const { id } = await newestRun();
    const again = { build: id, reason: "The network failed." };
    const { data } = await mcp.call("rerun_pipeline", again);
    expect(data.preview.needs_channel_name).toBe("production");
    expect(github.calledWith(RERUN)).toHaveLength(0);
    expect((await mcp.agree("rerun_pipeline", again)).data.done).toBe(true);
    expect(github.calledWith(RERUN)).toHaveLength(1);
  });

  it("asks for nothing but a yes when it published to dev, and keeps production's role", async () => {
    await deliver("workflow_run", runPayload());
    await finish();
    const { id } = await newestRun();
    const again = { build: id, reason: "The network failed." };
    const setChannel = (channel_name: string) =>
      ctx.db.updateTable("builds").set({ channel_name }).where("id", "=", id).execute();
    await setChannel("dev");
    const { data } = await mcp.call("rerun_pipeline", again);
    expect(data.preview).toMatchObject({ publishes_to: "dev", needs_channel_name: null });

    await setChannel("prod");
    const developer = await ctx.key(owner.id, { appId: app.id, role: "developer" });
    const refused = await ctx.request(`/api/builds/${id}/rerun`, {
      method: "POST",
      token: developer,
      json: { failed_only: true },
    });
    expect(refused.status).toBe(403);
    expect(github.calledWith(RERUN)).toHaveLength(0);
  });

  it("is cancelled at once", async () => {
    await deliver("workflow_run", runPayload({ status: "in_progress" }));
    const { id } = await newestRun();
    const cancelled = await mcp.call("cancel_pipeline", { build: id, reason: "Wrong branch." });
    expect(cancelled.data.done).toBe(true);
    expect((await mcp.audited(APP, "ci.run.cancel"))[0]?.details).toMatchObject({ build_id: id });
  });

  it("gives any finished job's log, a step of it, or the lines that matter", async () => {
    github.on(`GET /repos/${REPO}/actions/jobs/:id/logs`, {
      body: [
        "2026-10-02T10:01:00.10Z ##[group]Run capuchoo deploy ota",
        "2026-10-02T10:01:01.00Z Uploading",
        "2026-10-02T10:01:02.00Z Published 1.2.0",
      ].join("\n"),
      headers: { "content-type": "text/plain" },
    });
    await deliver("workflow_run", runPayload());
    await deliver(
      "workflow_job",
      jobPayload({
        status: "completed",
        conclusion: "success",
        completed_at: "2026-10-02T10:01:05Z",
        steps: [
          {
            name: "Publish",
            status: "completed",
            conclusion: "success",
            number: 1,
            started_at: "2026-10-02T10:01:00Z",
            completed_at: "2026-10-02T10:01:05Z",
          },
        ],
      }),
    );
    const { id } = await newestRun();
    const { data: detail } = await mcp.call("build_details", { build: id });
    const job = detail.jobs[0].name;
    const whole = await mcp.call("job_log", { build: id, job });
    expect(whole.data).toMatchObject({ available: true, truncated: false });
    expect(whole.data.log.at(-1)).toBe("Published 1.2.0");
    expect(whole.data.steps).toHaveLength(1);
    const found = await mcp.call("job_log", { build: id, job, step: 1, find: "PUBLISHED" });
    expect(found.data.log).toEqual(["Published 1.2.0"]);
    const last = await mcp.call("job_log", { build: id, job, lines: 1 });
    expect(last.data).toMatchObject({ log: ["Published 1.2.0"], truncated: true });
    expect((await mcp.call("job_log", { build: id, job: "nope" })).data.error).toContain(job);
    expect((await mcp.call("job_log", { build: id, job, step: 9 })).data.reason).toBe(
      "unknown_step",
    );
  });
});
