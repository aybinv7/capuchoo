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

const details = async (channel: string) =>
  (await mcp.call("channel_details", { app: APP, channel })).data.channel;

describe("creating a channel through MCP", () => {
  it("adds one at once, and a client channel that follows another", async () => {
    const beta = await mcp.call("create_channel", {
      app: APP,
      name: "beta",
      environment: "staging",
      reason: "Friends try it first.",
    });
    expect(beta.data).toMatchObject({
      done: true,
      channel: {
        name: "beta",
        environment: "staging",
        kind: "release",
        switches: { public: false },
      },
    });
    const client = await mcp.call("create_channel", {
      app: APP,
      name: "prod-contoso",
      follows: "prod",
    });
    expect(client.data.channel).toMatchObject({ kind: "client", environment: "prod" });
    expect((await mcp.audited(APP, "channel.create")).map((entry) => entry.details)).toContainEqual(
      expect.objectContaining({ channel: "beta", via: "mcp", reason: "Friends try it first." }),
    );
  });

  it("refuses a taken name, a bad one, and one without an environment", async () => {
    const create = (args: Record<string, unknown>) =>
      mcp.call("create_channel", { app: APP, ...args });
    expect((await create({ name: "dev", environment: "dev" })).data.reason).toBe("channel_exists");
    expect((await create({ name: "two words", environment: "dev" })).error).toBe(true);
    expect((await create({ name: "beta" })).error).toBe(true);
    expect((await create({ name: "beta", follows: "nowhere" })).error).toBe(true);
  });
});

describe("changing a channel through MCP", () => {
  const off = { app: APP, channel: "prod", android_enabled: false, reason: "A bad build." };

  it("shows what changes, and changes production only once its name is typed", async () => {
    const { data } = await mcp.call("update_channel", off);
    expect(data.preview).toMatchObject({
      channel: "prod",
      needs_channel_name: "prod",
      changes: [{ what: "android_enabled", from: true, to: false }],
      reach: { devices: 0 },
    });
    const untyped = await mcp.call("update_channel", { ...off, confirmation: data.confirmation });
    expect(untyped.data.reason).toBe("confirm_channel_name");
    expect((await details("prod")).switches.android_enabled).toBe(true);

    expect((await mcp.agree("update_channel", off)).data).toMatchObject({ done: true });
    expect((await details("prod")).switches.android_enabled).toBe(false);
    expect((await mcp.audited(APP, "channel.update"))[0]?.details).toMatchObject({
      channel: "prod",
      android_enabled: false,
      reason: "A bad build.",
      via: "mcp",
    });
  });

  it("names the public switch as it is given, and has nothing to do twice", async () => {
    const open = { app: APP, channel: "staging", public: true, reason: "Let them choose it." };
    const { data } = await mcp.call("update_channel", open);
    expect(data.preview.changes).toEqual([{ what: "public", from: false, to: true }]);
    expect(data.preview.needs_channel_name).toBeNull();
    await mcp.agree("update_channel", open);
    expect((await mcp.call("update_channel", open)).data).toMatchObject({
      done: true,
      changed: false,
    });
  });

  it("warns that a new name loses the apps that know the old one", async () => {
    const rename = { app: APP, channel: "staging", name: "beta", reason: "It is the beta." };
    const { data } = await mcp.call("update_channel", rename);
    expect(data.preview.warning).toContain('"staging"');
    expect((await mcp.agree("update_channel", rename)).data.channel.name).toBe("beta");
    expect((await mcp.call("channel_details", { app: APP, channel: "staging" })).error).toBe(true);
  });

  it("voids a preview once the switch was moved by somebody else", async () => {
    const both = {
      app: APP,
      channel: "dev",
      allow_emulator: false,
      allow_dev: false,
      reason: "Phones only.",
    };
    const { data } = await mcp.call("update_channel", both);
    await mcp.agree("update_channel", {
      app: APP,
      channel: "dev",
      allow_emulator: false,
      reason: "Somebody else.",
    });
    const late = await mcp.call("update_channel", { ...both, confirmation: data.confirmation });
    expect(late.data.reason).toBe("confirmation_mismatch");
  });
});

describe("deleting a channel through MCP", () => {
  it("asks for the name of any channel, then deletes it", async () => {
    const gone = { app: APP, channel: "staging", reason: "Nobody uses it." };
    const { data } = await mcp.call("delete_channel", gone);
    expect(data.preview).toMatchObject({ action: "delete", needs_channel_name: "staging" });
    const wrong = await mcp.call("delete_channel", {
      ...gone,
      confirmation: data.confirmation,
      confirm_channel_name: "dev",
    });
    expect(wrong.data.reason).toBe("confirm_channel_name");
    expect((await details("staging")).name).toBe("staging");
    expect((await mcp.agree("delete_channel", gone)).data).toEqual({
      done: true,
      deleted: "staging",
    });
    expect((await mcp.call("channel_details", { app: APP, channel: "staging" })).error).toBe(true);
  });

  it("refuses while a client channel follows it", async () => {
    await mcp.call("create_channel", { app: APP, name: "prod-contoso", follows: "prod" });
    const refused = await mcp.call("delete_channel", {
      app: APP,
      channel: "prod",
      reason: "Oops.",
    });
    expect(refused.data.reason).toBe("has_clients");
  });

  it("is an admin's to do, like creating and changing one", async () => {
    const developer = await ctx.key(owner.id, { appId: app.id, role: "developer" });
    for (const [tool, args] of [
      ["create_channel", { app: APP, name: "beta", environment: "dev" }],
      ["update_channel", { app: APP, channel: "dev", public: true, reason: "Not mine." }],
      ["delete_channel", { app: APP, channel: "dev", reason: "Not mine." }],
    ] as const) {
      const refused = await mcp.call(tool, args, developer);
      expect({ tool, reason: refused.data.reason }).toEqual({ tool, reason: "forbidden" });
    }
  });
});
