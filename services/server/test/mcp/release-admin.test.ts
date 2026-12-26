import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createTestContext, fakeZip, seedApp, uploadForm, type TestContext } from "../harness";
import { mcpClient } from "./client";

const APP = "com.acme.app";

let ctx: TestContext;
let owner: { id: string; token: string };
let app: { id: string };
let mcp: ReturnType<typeof mcpClient>;

beforeEach(async () => {
  ctx = await createTestContext();
  owner = await ctx.user("owner@acme.test");
  ({ app } = await seedApp(ctx, owner.token));
  mcp = mcpClient(ctx, await ctx.key(owner.id));
});
afterEach(() => ctx.close());

async function publish(channel: string, version: string): Promise<string> {
  const response = await ctx.request("/api/admin/upload", {
    method: "POST",
    token: owner.token,
    body: uploadForm(
      { app_id: APP, channel, flavour: channel, platform: "android", version_name: version },
      fakeZip(version),
    ),
  });
  expect(response.status).toBe(201);
  const { data } = await mcp.call("list_releases", { app: APP, kind: "ota" });
  return data.ota.find((release: { version: string }) => release.version === version).id;
}

describe("editing a release through MCP", () => {
  it("saves notes at once, and asks before phones must install it", async () => {
    const release = await publish("prod", "1.0.0");
    const noted = await mcp.call("edit_release", { release, notes: "Faster.", reason: "Typo." });
    expect(noted.data.release).toMatchObject({ notes: "Faster.", required: false });

    const force = { release, required: true, reason: "The old one loses messages." };
    const { data } = await mcp.call("edit_release", force);
    expect(data.preview).toMatchObject({ served_by: ["prod"], needs_channel_name: "prod" });
    expect((await mcp.agree("edit_release", force)).data.release.required).toBe(true);
    expect((await mcp.audited(APP, "bundle.update"))[0]?.details).toMatchObject({
      version: "1.0.0",
      required: true,
      via: "mcp",
    });
    expect((await mcp.call("edit_release", force)).data.changed).toBe(false);
  });

  it("keeps production's role", async () => {
    const release = await publish("prod", "1.0.0");
    const developer = await ctx.key(owner.id, { appId: app.id, role: "developer" });
    const refused = await mcp.call(
      "edit_release",
      { release, notes: "Mine.", reason: "Not mine." },
      developer,
    );
    expect(refused.data.reason).toBe("forbidden");
  });
});

describe("deleting a release through MCP", () => {
  it("refuses one that is served, and asks for the version of any other", async () => {
    const old = await publish("dev", "1.0.0");
    const current = await publish("dev", "1.1.0");
    const served = await mcp.call("delete_release", { release: current, reason: "Old." });
    expect(served.data.reason).toBe("still_served");

    const gone = { release: old, reason: "Old." };
    const { data } = await mcp.call("delete_release", gone);
    expect(data.preview).toMatchObject({ needs_version: "1.0.0" });
    const untyped = await mcp.call("delete_release", { ...gone, confirmation: data.confirmation });
    expect(untyped.data.reason).toBe("confirm_version");
    expect((await mcp.agree("delete_release", gone)).data).toEqual({
      done: true,
      deleted: "1.0.0",
    });
    const left = await mcp.call("list_releases", { app: APP, kind: "ota" });
    expect(left.data.ota.map((release: { version: string }) => release.version)).toEqual(["1.1.0"]);
    expect((await mcp.call("delete_release", gone)).data.reason).toBe("not_found");
  });
});
