import { renderGithubWorkflow } from "@capuchoo/core";
import { expect } from "vite-plus/test";
import { linkInstallation } from "../src/repositories/github-installations";
import { FakeProvider } from "./fake-provider";
import { seedApp, type TestContext } from "./harness";

export const REPO = "acme/app";
export const REPO_ID = 9001;
export const INSTALLATION = "777";

export function fakeGithub(): FakeProvider {
  return new FakeProvider()
    .on("POST /app/installations/:id/access_tokens", {
      status: 201,
      body: {
        token: "ghs_installation",
        expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      },
    })
    .on(`GET /repositories/${REPO_ID}`, {
      body: {
        id: REPO_ID,
        full_name: REPO,
        private: true,
        default_branch: "main",
        html_url: `https://github.com/${REPO}`,
      },
    })
    .on(`GET /repos/${REPO}/contents/.github/workflows/capuchoo.yml`, {
      body: renderGithubWorkflow({ cliVersion: "1.0.0", clients: ["acme"] }),
    });
}

export async function linkedApp(ctx: TestContext) {
  const owner = await ctx.user("owner@acme.test");
  const seeded = await seedApp(ctx, owner.token);
  const installation = await linkInstallation(ctx.db, {
    organizationId: seeded.org.id,
    installationId: INSTALLATION,
    accountLogin: "acme",
    accountType: "Organization",
    repositorySelection: "selected",
    suspendedAt: null,
    createdBy: owner.id,
  });
  const linked = await ctx.request(`/api/apps/${seeded.app.id}/ci/github`, {
    method: "PUT",
    token: owner.token,
    json: { installation: installation.id, repository_id: REPO_ID },
  });
  expect(linked.status).toBe(200);
  return { owner, ...seeded, installation };
}

export const runPayload = (overrides: Record<string, unknown> = {}) => ({
  action: "requested",
  installation: { id: Number(INSTALLATION) },
  repository: { id: REPO_ID, full_name: REPO },
  workflow_run: {
    id: 555,
    run_attempt: 1,
    status: "queued",
    conclusion: null,
    head_sha: "abc123",
    head_branch: "staging",
    event: "push",
    display_title: "Fix login",
    name: "Capuchoo",
    html_url: `https://github.com/${REPO}/actions/runs/555`,
    path: ".github/workflows/capuchoo.yml",
    run_started_at: "2026-10-02T10:00:00Z",
    updated_at: "2026-10-02T10:00:00Z",
    ...overrides,
  },
});

export const jobPayload = (overrides: Record<string, unknown> = {}) => ({
  action: "in_progress",
  installation: { id: Number(INSTALLATION) },
  repository: { id: REPO_ID, full_name: REPO },
  workflow_job: {
    id: 1001,
    run_id: 555,
    run_attempt: 1,
    name: "publish-ota",
    status: "in_progress",
    conclusion: null,
    started_at: "2026-10-02T10:01:00Z",
    completed_at: null,
    html_url: `https://github.com/${REPO}/actions/runs/555/job/1001`,
    runner_name: "GitHub Actions 2",
    workflow_name: "Capuchoo",
    head_sha: "abc123",
    head_branch: "staging",
    steps: [{ name: "Set up job", status: "completed", conclusion: "success", number: 1 }],
    ...overrides,
  },
});
