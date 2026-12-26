import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { closeOpenBuild } from "../src/repositories/builds";
import { runRetention } from "../src/services/retention";
import { type FakeProvider, githubAppEnv, githubDelivery } from "./fake-provider";
import { REPO, fakeGithub, jobPayload, linkedApp, runPayload } from "./github-fixtures";
import { createTestContext, fakeZip, uploadForm, type TestContext } from "./harness";

const fromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

const STEPS = [
  { name: "Set up job", status: "completed", conclusion: "success", number: 1 },
  { name: "Publish", status: "in_progress", conclusion: null, number: 2 },
  { name: "Clean up", status: "queued", conclusion: null, number: 3 },
];

interface DetailJob {
  id: string;
  name: string;
  status: string;
  steps: Array<{ name: string; status: string }>;
}
interface DetailChild {
  id: string;
  status: string;
  error: string | null;
  bundle_id: string | null;
}
interface Detail {
  id: string;
  status: string;
  jobs: DetailJob[];
  children: DetailChild[];
}

describe("how a run ends", () => {
  let ctx: TestContext;
  let github: FakeProvider;
  let token: string;
  let appId: string;

  beforeEach(async () => {
    github = fakeGithub();
    ctx = await createTestContext(githubAppEnv(), github.fetch);
    const { owner, app } = await linkedApp(ctx);
    token = owner.token;
    appId = app.id;
  });
  afterEach(() => ctx.close());

  const send = (event: string, payload: unknown) =>
    ctx.request("/api/integrations/github/webhook", githubDelivery(event, payload));

  const reportRun = (overrides: Record<string, unknown> = {}) =>
    send(
      "workflow_run",
      runPayload({ status: "in_progress", run_started_at: fromNow(-20), ...overrides }),
    );

  const reportJob = (overrides: Record<string, unknown> = {}) =>
    send("workflow_job", jobPayload({ started_at: fromNow(-10), steps: STEPS, ...overrides }));

  const finishRun = (conclusion: string) =>
    reportRun({ status: "completed", conclusion, updated_at: fromNow(1) });

  async function read(id?: string): Promise<Detail> {
    const [run] = await (
      await ctx.request(`/api/apps/${appId}/builds?scope=top`, { token })
    ).json();
    return (await ctx.request(`/api/builds/${id ?? run.id}`, { token })).json();
  }

  const post = async (path: string, json: unknown) =>
    (await ctx.request(path, { method: "POST", token, json })).json();

  const deploy = (attempt = 1) =>
    post(`/api/apps/${appId}/builds`, {
      kind: "ota",
      channel: "staging",
      version: `1.0.${attempt}`,
      source: "github",
      ci: { provider: "github", run_id: "555", run_attempt: attempt, job: "publish-ota" },
    });

  const upload = (buildId: string) =>
    ctx.request("/api/admin/upload", {
      method: "POST",
      token,
      body: uploadForm(
        {
          app_id: "com.acme.app",
          platform: "android",
          version_name: "1.0.1",
          flavour: "staging",
          channel: "staging",
          build_id: buildId,
        },
        fakeZip("run-status"),
      ),
    });

  describe("a job whose end never arrived", () => {
    it("is not running in a run that failed, and is not called a success", async () => {
      await reportRun();
      await reportJob();
      expect((await read()).jobs[0]?.status).toBe("running");
      await finishRun("failure");

      const detail = await read();
      expect(detail.status).toBe("failed");
      expect(detail.jobs[0]?.status).toBe("cancelled");
      expect(detail.jobs[0]?.steps.map((step) => step.status)).toEqual([
        "succeeded",
        "cancelled",
        "pending",
      ]);
    });

    it("ended well in a run that did", async () => {
      await reportRun();
      await reportJob();
      await finishRun("success");
      expect((await read()).jobs[0]?.status).toBe("succeeded");
    });

    it("is read back from GitHub as the run finishes, and kept", async () => {
      await reportRun();
      await reportJob();
      github
        .on(`GET /repos/${REPO}/actions/runs/555`, {
          body: runPayload({ status: "completed", conclusion: "failure", updated_at: fromNow(1) })
            .workflow_run,
        })
        .on(`GET /repos/${REPO}/actions/runs/555/jobs`, {
          body: {
            jobs: [
              jobPayload({ status: "completed", conclusion: "failure", completed_at: fromNow(0) })
                .workflow_job,
            ],
          },
        });
      await finishRun("failure");

      const stored = await ctx.db
        .selectFrom("build_jobs")
        .select(["status", "finished_at"])
        .executeTakeFirstOrThrow();
      expect(stored.status).toBe("failed");
      expect(stored.finished_at).not.toBeNull();
      expect((await read()).jobs[0]?.status).toBe("failed");
    });

    it("is asked for again when an old run is opened, not on every read", async () => {
      await reportRun();
      await reportJob();
      await ctx.db
        .updateTable("builds")
        .set({ status: "failed", finished_at: new Date(fromNow(1)) })
        .execute();
      const asked = () => github.calledWith(`GET /repos/${REPO}/actions/runs/555`).length;
      await read();
      await read();
      expect(asked()).toBe(1);
    });

    it("costs no call when every job reported its end", async () => {
      await reportRun();
      await reportJob({ status: "completed", conclusion: "success", completed_at: fromNow(0) });
      await finishRun("success");
      await read();
      expect(github.calledWith(`GET /repos/${REPO}/actions/runs/555`)).toHaveLength(0);
    });

    it("lets its log be read once the run is over", async () => {
      await reportRun();
      await reportJob();
      github.on(`GET /repos/${REPO}/actions/jobs/:id/logs`, { body: "hello from the runner" });
      const running = await read();
      const path = `/api/builds/${running.id}/jobs/${running.jobs[0]?.id}/logs`;
      expect(await (await ctx.request(path, { token })).json()).toMatchObject({
        available: false,
        reason: "running",
      });
      await finishRun("cancelled");
      expect(await (await ctx.request(path, { token })).json()).toMatchObject({ available: true });
    });
  });

  describe("a deploy whose end never arrived", () => {
    const only = (detail: Detail) => detail.children[0];

    it("is cancelled with the run that stopped it", async () => {
      await reportRun();
      await deploy();
      expect(only(await read())?.status).toBe("running");
      await finishRun("cancelled");
      expect(only(await read())?.status).toBe("cancelled");
    });

    it("succeeded when the server holds what it published, however the run ended", async () => {
      await reportRun();
      const child = await deploy();
      expect((await upload(child.id)).status).toBe(201);
      expect(only(await read())?.status).toBe("running");
      await finishRun("failure");

      const bundle = await ctx.db.selectFrom("bundles").select("id").executeTakeFirstOrThrow();
      expect(only(await read())).toMatchObject({ status: "succeeded", bundle_id: bundle.id });
    });

    it("does not keep running beside the deploy of a re-run", async () => {
      await reportRun();
      await deploy(1);
      await finishRun("cancelled");
      await reportRun({ run_attempt: 2 });
      await deploy(2);
      const detail = await read();
      expect(detail.status).toBe("running");
      expect(detail.children.map((child) => child.status)).toEqual(["cancelled", "running"]);
    });

    it("reads the same opened on its own", async () => {
      await reportRun();
      const child = await deploy();
      await finishRun("cancelled");
      expect((await read(child.id)).status).toBe("cancelled");
    });

    it("reads as its run ended where the server had only stopped waiting", async () => {
      await reportRun();
      await deploy();
      await finishRun("success");
      await ctx.db
        .updateTable("builds")
        .set({ status: "failed", error: "No progress reported before the timeout" })
        .where("kind", "=", "ota")
        .execute();
      expect(only(await read())).toMatchObject({ status: "succeeded", error: null });
    });

    it("keeps a failure it did report, even in a run that succeeded", async () => {
      await reportRun();
      const child = await deploy();
      await post(`/api/builds/${child.id}/finish`, { status: "failed", error: "gradle" });
      await finishRun("success");
      expect(only(await read())).toMatchObject({ status: "failed", error: "gradle" });
    });
  });

  describe("the housekeeping pass", () => {
    const age = () =>
      ctx.db
        .updateTable("builds")
        .set({ created_at: new Date(fromNow(-180)) })
        .where("kind", "=", "ota")
        .execute();
    const stored = (id: string) =>
      ctx.db
        .selectFrom("builds")
        .select(["status", "error", "bundle_id", "finished_at"])
        .where("id", "=", id)
        .executeTakeFirstOrThrow();

    it("closes a published deploy as succeeded, not as timed out", async () => {
      const child = await deploy();
      await upload(child.id);
      await age();
      const seen: unknown[] = [];
      ctx.deps.hub.subscribe(appId, (event) => {
        if (event.type === "build") seen.push((event.data as { status: string }).status);
      });
      expect((await runRetention(ctx.deps)).builds).toBe(1);

      const row = await stored(child.id);
      expect(row).toMatchObject({ status: "succeeded", error: null });
      expect(row.bundle_id).not.toBeNull();
      expect(row.finished_at).not.toBeNull();
      expect(seen).toEqual(["succeeded"]);
    });

    it("closes a deploy as its run ended", async () => {
      await reportRun();
      const child = await deploy();
      await finishRun("cancelled");
      await age();
      await runRetention(ctx.deps);
      expect((await stored(child.id)).status).toBe("cancelled");
    });

    it("never overwrites an end the deploy reported meanwhile", async () => {
      const child = await deploy();
      const close = () => closeOpenBuild(ctx.db, child.id, { status: "failed", error: "late" });
      await post(`/api/builds/${child.id}/finish`, { status: "succeeded" });
      expect(await close()).toBeUndefined();
      expect(await stored(child.id)).toMatchObject({ status: "succeeded", error: null });
    });

    it("still gives up on a deploy nothing is known of, and leaves a recent one alone", async () => {
      const lost = await post(`/api/apps/${appId}/builds`, { kind: "ota", version: "2.0.0" });
      await age();
      const recent = await post(`/api/apps/${appId}/builds`, { kind: "ota", version: "2.0.1" });
      expect((await runRetention(ctx.deps)).builds).toBe(1);
      expect(await stored(lost.id)).toMatchObject({
        status: "failed",
        error: "No progress reported before the timeout",
      });
      expect((await stored(recent.id)).status).toBe("running");
    });
  });
});
