import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createTestContext, seedApp, type TestContext } from "../harness";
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

const configuration = async () => (await mcp.call("app_configuration", { app: APP })).data;

describe("an app's settings through MCP", () => {
  it("says how the app is set up", async () => {
    expect(await configuration()).toMatchObject({
      app: { id: app.id, bundle_id: APP, your_role: "admin" },
      one_build_for_every_channel: { on: false, from_build: null },
      identifiers: [{ bundle_id: APP, flavour: null }],
      update_signing: { has_key: false, required: false },
      ci: { provider: null, can_start_runs: false },
    });
    expect((await configuration()).channels).toHaveLength(3);
  });

  it("turns one build for every channel on once confirmed, and off again", async () => {
    const on = { app: APP, one_build_for_every_channel: true, reason: "Test once, ship once." };
    const { data } = await mcp.call("update_app", on);
    expect(data.preview.one_build_for_every_channel).toMatchObject({ to: true, from_build: 1 });
    expect((await configuration()).one_build_for_every_channel.on).toBe(false);
    expect((await mcp.agree("update_app", on)).data.one_build_for_every_channel).toEqual({
      on: true,
      from_build: 1,
    });
    expect((await mcp.call("update_app", on)).data).toEqual({ done: true, changed: false });
    await mcp.agree("update_app", { ...on, one_build_for_every_channel: false });
    expect((await configuration()).one_build_for_every_channel.on).toBe(false);
    expect((await mcp.audited(APP, "app.update"))[0]?.details).toMatchObject({
      shared_builds: false,
      via: "mcp",
      reason: on.reason,
    });
  });

  it("refuses it, before any preview, while a flavour is a separate app", async () => {
    await mcp.call("add_identifier", { app: APP, bundle_id: `${APP}.dev`, flavour: "dev" });
    const refused = await mcp.call("update_app", {
      app: APP,
      one_build_for_every_channel: true,
      reason: "Test once.",
    });
    expect(refused.data).toMatchObject({ reason: "separate_apps" });
    expect(refused.data.error).toContain(`${APP}.dev`);
  });

  it("saves a new name at once", async () => {
    const renamed = await mcp.call("update_app", {
      app: APP,
      name: "Acme One",
      reason: "Its name.",
    });
    expect(renamed.data).toMatchObject({ done: true, changed: true, name: "Acme One" });
    expect((await configuration()).app.name).toBe("Acme One");
  });
});

describe("application ids through MCP", () => {
  it("adds one at once and takes it away once confirmed", async () => {
    const next = `${APP}.next`;
    expect((await mcp.call("add_identifier", { app: APP, bundle_id: next })).data).toMatchObject({
      done: true,
      identifier: { bundle_id: next, flavour: null, platform: "all" },
    });
    const again = await mcp.call("add_identifier", { app: APP, bundle_id: next });
    expect(again.data.reason).toBe("identifier_taken");

    const drop = { app: APP, bundle_id: next, reason: "It was a trial." };
    expect((await mcp.call("remove_identifier", drop)).data.preview.effect).toContain("no more");
    expect((await configuration()).identifiers).toHaveLength(2);
    expect((await mcp.agree("remove_identifier", drop)).data).toEqual({
      done: true,
      removed: next,
    });
    expect((await configuration()).identifiers).toHaveLength(1);
  });

  it("keeps the first one, and leaves all of this to admins", async () => {
    const first = await mcp.call("remove_identifier", {
      app: APP,
      bundle_id: APP,
      reason: "Oops.",
    });
    expect(first.data.reason).toBe("primary_identifier");
    const developer = await ctx.key(owner.id, { appId: app.id, role: "developer" });
    for (const [tool, args] of [
      ["update_app", { app: APP, name: "Mine", reason: "Not mine." }],
      ["add_identifier", { app: APP, bundle_id: "com.other.app" }],
      ["remove_identifier", { app: APP, bundle_id: APP, reason: "Not mine." }],
    ] as const) {
      const refused = await mcp.call(tool, args, developer);
      expect({ tool, reason: refused.data.reason }).toEqual({ tool, reason: "forbidden" });
    }
    expect((await mcp.call("app_configuration", { app: APP }, developer)).error).toBe(false);
  });
});
