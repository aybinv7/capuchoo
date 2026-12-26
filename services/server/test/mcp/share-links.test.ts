import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  BASE,
  createTestContext,
  fakeZip,
  seedApp,
  uploadForm,
  type TestContext,
} from "../harness";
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
  await ctx.request("/api/admin/native-upload", {
    method: "POST",
    token: owner.token,
    body: uploadForm(
      {
        app_id: APP,
        channel: "dev",
        flavour: "dev",
        platform: "android",
        version_name: "1.0.0",
        version_code: "1",
      },
      fakeZip("apk"),
      "app.apk",
    ),
  });
});
afterEach(() => ctx.close());

const links = async () => (await mcp.call("list_share_links", { app: APP })).data.links;
const open = async (url: string) => (await ctx.request(url.slice(BASE.length))).status;
const share = { app: APP, channel: "dev", days: 3, reason: "A friend wants it." };

describe("download links through MCP", () => {
  it("makes one once confirmed, and turns it off", async () => {
    const { data } = await mcp.call("create_share_link", share);
    expect(data.preview).toMatchObject({ channel: "dev", days: 3, links_open_now: 0 });
    expect(await links()).toHaveLength(0);

    const made = await mcp.agree("create_share_link", share);
    const { id, url } = made.data.link;
    expect(url.startsWith(`${BASE}/api/share/`)).toBe(true);
    expect(await open(url)).toBe(200);
    expect(await links()).toEqual([expect.objectContaining({ id, url, target: "channel" })]);

    const off = await mcp.call("turn_off_share_link", { app: APP, link: id, reason: "Got it." });
    expect(off.data.done).toBe(true);
    expect(await open(url)).toBe(410);
    expect((await mcp.audited(APP, "share.revoke"))[0]?.details).toMatchObject({
      via: "mcp",
      reason: "Got it.",
    });
  });

  it("does not make a second one from the same confirmation", async () => {
    const { data } = await mcp.call("create_share_link", share);
    const confirmed = { ...share, confirmation: data.confirmation };
    expect((await mcp.call("create_share_link", confirmed)).data.done).toBe(true);
    const replayed = await mcp.call("create_share_link", confirmed);
    expect(replayed.data.reason).toBe("confirmation_mismatch");
    expect(await links()).toHaveLength(1);
  });

  it("wants one thing to share, and the role that delivers there", async () => {
    const { channel: _, ...nothing } = share;
    expect((await mcp.call("create_share_link", nothing)).error).toBe(true);
    const developer = await ctx.key(owner.id, { appId: app.id, role: "developer" });
    const refused = await mcp.call("create_share_link", { ...share, channel: "prod" }, developer);
    expect(refused.data.reason).toBe("forbidden");
  });
});
