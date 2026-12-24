import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createTestContext, seedApp, type TestContext } from "../harness";

let ctx: TestContext;
let owner: { id: string; token: string };
let app: { id: string };
let key: string;

const APP = "com.acme.app";
const PER_DAY = {
  app: APP,
  key: "momentsPerDay",
  kind: "integer",
  minimum: 1,
  maximum: 50,
  default: 3,
  description: "How many Moments a person may share in a day.",
  reason: "The limit moves here.",
};

beforeEach(async () => {
  ctx = await createTestContext();
  owner = await ctx.user("owner@acme.test");
  ({ app } = await seedApp(ctx, owner.token, APP));
  key = await ctx.key(owner.id);
});
afterEach(async () => {
  await ctx.close();
});

async function call(name: string, args: Record<string, unknown>, token = key) {
  const response = await ctx.request("/api/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  const { result } = (await response.json()) as {
    result: { content: { text: string }[]; isError?: boolean };
  };
  return { error: Boolean(result.isError), data: JSON.parse(result.content[0]?.text ?? "null") };
}

/** Asks for the preview, then confirms it as a person who agreed would. */
async function agree(name: string, args: Record<string, unknown>) {
  const { data: preview } = await call(name, args);
  return call(name, {
    ...args,
    confirmation: preview.confirmation,
    confirm_channel_name: preview.preview.needs_channel_name ?? undefined,
  });
}

async function served(channel: string) {
  const response = await ctx.request(`/api/settings?app_id=${APP}&channel=${channel}`);
  return ((await response.json()) as { settings: Record<string, unknown> }).settings;
}

describe("remote settings through MCP", () => {
  it("previews a new setting, changes nothing, then adds it once confirmed", async () => {
    const { data } = await call("define_setting", PER_DAY);
    expect(data.preview).toMatchObject({
      action: "setting.create",
      needs_channel_name: "prod",
      reason: PER_DAY.reason,
    });
    expect(data.preview.channels_changed).toHaveLength(3);
    expect(await served("prod")).toEqual({});
    const unnamed = await call("define_setting", { ...PER_DAY, confirmation: data.confirmation });
    expect(unnamed.data.reason).toBe("confirm_channel_name");
    expect(await served("prod")).toEqual({});
    expect((await agree("define_setting", PER_DAY)).data).toMatchObject({
      done: true,
      setting: { key: "momentsPerDay", default: 3, revision: 1 },
    });
    expect(await served("prod")).toEqual({ momentsPerDay: 3 });
  });

  it("a confirmation is only good for the value and the state that were shown", async () => {
    await agree("define_setting", PER_DAY);
    const change = { app: APP, key: "momentsPerDay", value: 5, reason: "People asked." };
    const { data: preview } = await call("set_setting", change);
    expect(preview.preview.channels_changed).toContainEqual({
      channel: "prod",
      environment: "prod",
      from: 3,
      to: 5,
      devices: 0,
    });
    const confirmed = { confirmation: preview.confirmation, confirm_channel_name: "prod" };
    const other = await call("set_setting", { ...change, value: 50, ...confirmed });
    expect(other.data.reason).toBe("confirmation_mismatch");
    await agree("set_setting", { ...change, channel: "dev", value: 9 });
    const late = await call("set_setting", { ...change, ...confirmed });
    expect(late.data.reason).toBe("confirmation_mismatch");
    expect(await served("prod")).toEqual({ momentsPerDay: 3 });
  });

  it("changes one channel without a name when it is not production, and gives it back", async () => {
    await agree("define_setting", PER_DAY);
    const change = { app: APP, key: "momentsPerDay", channel: "dev", reason: "Try more." };
    const { data } = await call("set_setting", { ...change, value: 9 });
    expect(data.preview.needs_channel_name).toBeNull();
    await call("set_setting", { ...change, value: 9, confirmation: data.confirmation });
    expect([await served("dev"), await served("prod")]).toEqual([
      { momentsPerDay: 9 },
      { momentsPerDay: 3 },
    ]);
    const again = await call("set_setting", { ...change, value: 9 });
    expect(again.data).toEqual({ done: true, changed: false, setting: "momentsPerDay" });
    await agree("set_setting", change);
    expect(await served("dev")).toEqual({ momentsPerDay: 3 });
  });

  it("says who changed what, and lists what there is", async () => {
    await agree("define_setting", PER_DAY);
    await agree("set_setting", {
      app: APP,
      key: "momentsPerDay",
      channel: "dev",
      value: 9,
      reason: "Try more.",
    });
    const one = await call("list_settings", { app: APP, key: "momentsPerDay" });
    expect(one.data.history[0]).toMatchObject({
      action: "setting.value",
      by: "owner@acme.test",
      with_key: true,
      details: { channel: "dev", from: null, to: 9, reason: "Try more.", via: "mcp" },
    });
    const all = await call("list_settings", { app: APP });
    expect(all.data.settings).toHaveLength(1);
    expect(all.data.channels).toContainEqual({ name: "prod", environment: "prod" });
  });

  it("refuses a kind that changes, a value that does not fit and a setting nobody added", async () => {
    await agree("define_setting", PER_DAY);
    const base = { app: APP, key: "momentsPerDay", reason: "A mistake." };
    for (const [tool, args] of [
      ["define_setting", { ...base, kind: "text" }],
      ["define_setting", { ...base, default: 9 }],
      ["define_setting", { ...base, key: "other" }],
      ["set_setting", { ...base, value: 0 }],
      ["set_setting", { ...base, value: "9" }],
      ["set_setting", base],
      ["set_setting", { ...base, key: "other", value: 1 }],
    ] as const) {
      expect({ args, error: (await call(tool, args)).error }).toEqual({ args, error: true });
    }
    expect(await served("prod")).toEqual({ momentsPerDay: 3 });
  });

  it("deletes a setting, and lets a capped key only read or stay off production", async () => {
    await agree("define_setting", PER_DAY);
    const reader = await ctx.key(owner.id, { appId: app.id, role: "viewer" });
    const developer = await ctx.key(owner.id, { appId: app.id, role: "developer" });
    const change = { app: APP, key: "momentsPerDay", value: 5, reason: "People asked." };
    expect((await call("list_settings", { app: APP }, reader)).error).toBe(false);
    expect((await call("set_setting", { ...change, channel: "dev" }, reader)).error).toBe(true);
    expect((await call("set_setting", { ...change, channel: "dev" }, developer)).error).toBe(false);
    expect((await call("set_setting", change, developer)).error).toBe(true);
    const gone = { app: APP, key: "momentsPerDay", reason: "Nobody reads it." };
    expect((await call("delete_setting", gone, developer)).error).toBe(true);
    expect((await agree("delete_setting", gone)).data).toEqual({
      done: true,
      changed: true,
      setting: null,
    });
    expect(await served("prod")).toEqual({});
  });
});
