import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createTestContext, seedApp, type TestContext } from "../harness";
import { mcpClient } from "./client";

const APP = "com.acme.app";

let ctx: TestContext;
let owner: { id: string; token: string };
let app: { id: string };
let mcp: ReturnType<typeof mcpClient>;

const check = () =>
  ctx.request("/api/update", {
    method: "POST",
    json: {
      app_id: APP,
      device_id: "phone-1",
      platform: "android",
      version_name: "builtin",
      version_code: "10",
      defaultChannel: "dev",
    },
  });

beforeEach(async () => {
  ctx = await createTestContext();
  owner = await ctx.user("owner@acme.test");
  ({ app } = await seedApp(ctx, owner.token));
  mcp = mcpClient(ctx, await ctx.key(owner.id));
  await check();
});
afterEach(() => ctx.close());

const phones = async (channel: string) =>
  (await mcp.call("find_devices", { app: APP, channel })).data.devices;

describe("one phone through MCP", () => {
  it("moves it to a channel once confirmed, and gives it back its own", async () => {
    const move = { app: APP, device: "phone-1", channel: "staging", reason: "Try the next one." };
    const { data } = await mcp.call("assign_device", move);
    expect(data.preview).toMatchObject({ from: "dev", to: "staging", it_would_get: { ota: null } });
    expect((await mcp.agree("assign_device", move)).data).toMatchObject({
      done: true,
      assigned_to: "staging",
    });
    expect((await mcp.call("assign_device", move)).data.changed).toBe(false);
    await check();
    expect(await phones("staging")).toHaveLength(1);

    const back = { app: APP, device: "phone-1", reason: "Done trying." };
    expect((await mcp.agree("assign_device", back)).data.assigned_to).toBeNull();
    await check();
    expect(await phones("dev")).toHaveLength(1);
    expect((await mcp.audited(APP, "device.assign")).map((entry) => entry.details.channel)).toEqual(
      [null, "staging"],
    );
  });

  it("needs production's role to put a phone on production", async () => {
    const developer = await ctx.key(owner.id, { appId: app.id, role: "developer" });
    const refused = await mcp.call(
      "assign_device",
      { app: APP, device: "phone-1", channel: "prod", reason: "Not mine." },
      developer,
    );
    expect(refused.data.reason).toBe("forbidden");
  });

  it("forgets it once confirmed, until it checks in again", async () => {
    const gone = { app: APP, device: "phone-1", reason: "It was a test." };
    expect((await mcp.call("remove_device", gone)).data.preview.effect).toContain(
      "registers again",
    );
    expect(await phones("dev")).toHaveLength(1);
    expect((await mcp.agree("remove_device", gone)).data.done).toBe(true);
    expect(await phones("dev")).toHaveLength(0);
    await check();
    expect(await phones("dev")).toHaveLength(1);
  });
});
