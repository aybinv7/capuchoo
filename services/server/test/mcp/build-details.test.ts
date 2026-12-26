import { afterEach, beforeEach, expect, it } from "vite-plus/test";
import { createTestContext, seedApp, type TestContext } from "../harness";

let ctx: TestContext;
let token: string;
let appId: string;
let key: string;

beforeEach(async () => {
  ctx = await createTestContext();
  const owner = await ctx.user("owner@acme.test");
  token = owner.token;
  appId = (await seedApp(ctx, owner.token)).app.id;
  key = await ctx.key(owner.id);
});
afterEach(() => ctx.close());

const post = async (path: string, json: unknown) =>
  (await ctx.request(path, { method: "POST", token, json })).json();

async function buildDetails(build: string) {
  const response = await ctx.request("/api/mcp", {
    method: "POST",
    token: key,
    headers: { accept: "application/json, text/event-stream" },
    json: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "build_details", arguments: { build } },
    },
  });
  const { result } = await response.json();
  return JSON.parse(result.content[0].text);
}

it("gives each step of a deploy once, as it stands", async () => {
  const { id } = await post(`/api/apps/${appId}/builds`, { kind: "ota", version: "1.0.0" });
  const report = (step: string, status: string, message = "") =>
    post(`/api/builds/${id}/events`, { step, status, message });
  await report("web", "running", "Building the web app");
  await report("web", "succeeded");
  await report("upload", "running", "Uploading to Capuchoo");
  expect((await buildDetails(id)).steps).toEqual([
    { step: "web", status: "succeeded", message: "Building the web app" },
    { step: "upload", status: "running", message: "Uploading to Capuchoo" },
  ]);

  await post(`/api/builds/${id}/finish`, { status: "failed", error: "413" });
  expect((await buildDetails(id)).steps.at(-1)).toMatchObject({
    step: "upload",
    status: "cancelled",
  });
});
