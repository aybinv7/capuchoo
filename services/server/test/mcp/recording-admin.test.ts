import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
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

const rules = async () => (await mcp.call("list_recording_rules", { app: APP })).data.rules;

async function recorded() {
  const now = new Date();
  const session = await ctx.db
    .insertInto("recording_sessions")
    .values({
      app_id: app.id,
      session_key: randomUUID(),
      device_id: "phone-1",
      platform: "android",
      version_name: "1.0.0",
      start: "error",
      mode: "buffer",
      started_at: now,
      ended_at: now,
      last_segment_at: now,
      segment_count: 1,
      error_count: 0,
      finished: true,
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  const key = `recordings/${app.id}/${session.id}/0.ndjson.gz`;
  await ctx.deps.storage.put(key, Readable.from(Buffer.from("x")), "application/gzip");
  await ctx.db
    .insertInto("recording_segments")
    .values({
      session_id: session.id,
      seq: 0,
      storage_key: key,
      size_bytes: 1,
      raw_bytes: 1,
      events: 1,
      errors: 0,
      full_snapshot: true,
      started_at: now,
      ended_at: now,
    })
    .execute();
  return { id: session.id, key };
}

describe("recording rules through MCP", () => {
  it("lists them and takes one away", async () => {
    await mcp.call("set_recording_rule", {
      app: APP,
      scope: "channel",
      target: "dev",
      policy: { mode: "session" },
    });
    const [rule] = await rules();
    expect(rule).toMatchObject({ scope: "channel", policy: { mode: "session" } });
    const viewer = await ctx.key(owner.id, { appId: app.id, role: "viewer" });
    expect((await mcp.call("delete_recording_rule", { rule: rule.id }, viewer)).error).toBe(true);
    expect((await mcp.call("delete_recording_rule", { rule: rule.id })).data).toMatchObject({
      done: true,
      scope: "channel",
    });
    expect(await rules()).toEqual([]);
  });
});

describe("a recorded session through MCP", () => {
  it("is deleted with its files once confirmed", async () => {
    const { id, key } = await recorded();
    const gone = { session: id, reason: "It shows a private message." };
    expect((await mcp.call("delete_session", gone)).data.preview.session.id).toBe(id);
    expect(await ctx.deps.storage.stat(key)).toBeTruthy();
    expect((await mcp.agree("delete_session", gone)).data).toEqual({ done: true, deleted: id });
    expect(await ctx.deps.storage.stat(key)).toBeFalsy();
    expect((await mcp.call("session_timeline", { session: id })).data.reason).toBe("not_found");
    expect(await mcp.audited(APP, "recording.delete")).toHaveLength(1);
  });
});
