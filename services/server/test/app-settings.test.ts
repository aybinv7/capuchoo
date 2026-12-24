import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createTestContext, seedApp, type TestContext } from "./harness";

let ctx: TestContext;
let owner: { id: string; token: string };
let app: { id: string };
let channels: Record<string, { id: string; name: string }>;

const BUNDLE = "com.acme.app";
const PER_DAY = {
  key: "momentsPerDay",
  kind: "integer",
  description: "How many Moments a person may share in a day.",
  minimum: 1,
  maximum: 50,
  value: 3,
};

beforeEach(async () => {
  ctx = await createTestContext();
  owner = await ctx.user("owner@acme.test");
  ({ app, channels } = await seedApp(ctx, owner.token, BUNDLE));
});
afterEach(async () => {
  await ctx.close();
});

async function send(method: string, path: string, json?: unknown, token = owner.token) {
  const response = await ctx.request(`/api/apps/${app.id}/settings${path}`, {
    method,
    token,
    ...(json === undefined ? {} : { json }),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const create = (setting: Record<string, unknown> = PER_DAY) =>
  send("POST", "", { ...setting, confirm: "prod" });

const setValue = (key: string, change: Record<string, unknown>, token?: string) =>
  send("PUT", `/${key}/value`, change, token);

async function served(channel?: string, bundle = BUNDLE) {
  const query = new URLSearchParams({ app_id: bundle, ...(channel ? { channel } : {}) });
  const response = await ctx.request(`/api/settings?${query}`);
  return { response, body: (await response.json()) as { settings: Record<string, unknown> } };
}

async function auditRows() {
  const rows = await ctx.db
    .selectFrom("audit_log")
    .select(["action", "details", "actor_user_id"])
    .where("target_type", "=", "setting")
    .orderBy("id")
    .execute();
  return rows;
}

async function member(role: "viewer" | "developer") {
  const person = await ctx.user(`${role}@acme.test`);
  const granted = await ctx.request(`/api/apps/${app.id}/permissions`, {
    method: "POST",
    token: owner.token,
    json: { email: person.email, role },
  });
  expect(granted.status).toBeLessThan(300);
  return person;
}

describe("what an installed app is served", () => {
  it("is nothing for an app nobody registered, and for one without settings", async () => {
    for (const bundle of ["com.nobody.app", BUNDLE]) {
      const { response, body } = await served("prod", bundle);
      expect(response.status).toBe(200);
      expect(body).toEqual({ settings: {} });
    }
    expect((await ctx.request("/api/settings")).status).toBe(400);
  });

  it("is the default, a channel's own value where it has one, and typed", async () => {
    await create();
    await create({ key: "experimental", kind: "boolean", value: false });
    await create({ key: "look", kind: "choice", choices: ["lemma", "chrome"], value: "lemma" });
    expect(
      (await setValue("experimental", { channel: "dev", value: true, revision: 1 })).status,
    ).toBe(200);
    const usual = { momentsPerDay: 3, experimental: false, look: "lemma" };
    expect((await served("dev")).body.settings).toEqual({ ...usual, experimental: true });
    expect((await served("prod")).body.settings).toEqual(usual);
    expect((await served("no-such-channel")).body.settings).toEqual(usual);
    expect((await served()).body.settings).toEqual(usual);
  });

  it("is cacheable, needs no credential, and says when nothing changed", async () => {
    await create();
    const { response } = await served("prod");
    const etag = response.headers.get("etag") ?? "";
    expect(response.headers.get("cache-control")).toBe("public, max-age=60");
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    const again = await ctx.request(`/api/settings?app_id=${BUNDLE}&channel=prod`, {
      headers: { "if-none-match": `W/${etag}` },
    });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe("");
    await setValue("momentsPerDay", { value: 4, revision: 1, confirm: "prod" });
    const changed = await ctx.request(`/api/settings?app_id=${BUNDLE}&channel=prod`, {
      headers: { "if-none-match": etag },
    });
    expect(changed.status).toBe(200);
  });

  it("also comes with the update response, where apps already read their config", async () => {
    await create();
    await setValue("momentsPerDay", { channel: "dev", value: 9, revision: 1 });
    const check = await ctx.request("/api/update", {
      method: "POST",
      json: { app_id: BUNDLE, device_id: "d", platform: "android", channel: "dev" },
    });
    expect(((await check.json()) as { config: unknown }).config).toEqual({ momentsPerDay: 9 });
  });
});

describe("changing a setting", () => {
  it("refuses production without its name, and says what would change", async () => {
    expect((await send("POST", "", PER_DAY)).body.reason).toBe("confirm_production");
    await create();
    const refused = await setValue("momentsPerDay", { value: 5, revision: 1 });
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({
      reason: "confirm_production",
      confirm: "prod",
      effects: expect.arrayContaining([
        { channel: "prod", environment: "prod", from: 3, to: 5 },
      ]) as unknown,
    });
    expect((await served("prod")).body.settings.momentsPerDay).toBe(3);
    const done = await setValue("momentsPerDay", { value: 5, revision: 1, confirm: "prod" });
    expect(done.body).toMatchObject({ default: 5, revision: 2, updated_by: "owner@acme.test" });
    expect((await served("prod")).body.settings.momentsPerDay).toBe(5);
  });

  it("asks for nothing when production keeps what it has", async () => {
    await create();
    expect(
      (await setValue("momentsPerDay", { channel: "dev", value: 9, revision: 1 })).status,
    ).toBe(200);
    await setValue("momentsPerDay", { channel: "prod", value: 3, revision: 2 });
    const all = await setValue("momentsPerDay", { value: 7, revision: 3 });
    expect(all.status).toBe(200);
    expect((await served("prod")).body.settings.momentsPerDay).toBe(3);
    expect((await served("staging")).body.settings.momentsPerDay).toBe(7);
  });

  it("asks for the word production when it reaches several production channels", async () => {
    await ctx.request("/api/dashboard/channels", {
      method: "POST",
      token: owner.token,
      json: { app_id: app.id, name: "prod-acme", kind: "client", base: "prod" },
    });
    const refused = await send("POST", "", { ...PER_DAY, confirm: "prod" });
    expect(refused.body).toMatchObject({ reason: "confirm_production", confirm: "production" });
    expect((await send("POST", "", { ...PER_DAY, confirm: "production" })).status).toBe(200);
  });

  it("refuses a change made from an old copy", async () => {
    await create();
    await setValue("momentsPerDay", { channel: "dev", value: 9, revision: 1 });
    const late = await setValue("momentsPerDay", { channel: "dev", value: 8, revision: 1 });
    expect(late.status).toBe(409);
    expect(late.body.reason).toBe("setting_changed");
    expect((await served("dev")).body.settings.momentsPerDay).toBe(9);
  });

  it("two people creating one key at once make one setting", async () => {
    const both = await Promise.all([create(), create({ ...PER_DAY, value: 8 })]);
    expect(both.map((one) => one.status).sort((a, b) => a - b)).toEqual([200, 409]);
  });

  it.each([
    ["momentsPerDay", { value: 0 }],
    ["momentsPerDay", { value: 51 }],
    ["momentsPerDay", { value: "4" }],
    ["momentsPerDay", { value: null }],
    ["momentsPerDay", { value: { much: 1 } }],
    ["momentsPerDay", { channel: "dev", value: 1.5 }],
  ])("refuses a value that does not fit: %s %j", async (key, change) => {
    await create();
    const refused = await setValue(key, { ...change, revision: 1, confirm: "prod" });
    expect(refused.status).toBe(400);
    expect((await served("dev")).body.settings).toEqual({ momentsPerDay: 3 });
  });

  it("refuses an unknown channel, an unknown setting and a definition that makes no sense", async () => {
    await create();
    expect(
      (await setValue("momentsPerDay", { channel: "nowhere", value: 4, revision: 1 })).status,
    ).toBe(404);
    expect((await setValue("nothing", { value: 4, revision: 1 })).status).toBe(404);
    expect((await create()).body.reason).toBe("setting_exists");
    for (const bad of [
      { key: "9lives", kind: "boolean", value: true },
      { key: "look", kind: "choice", choices: ["one"], value: "one" },
      { key: "look", kind: "colour", value: "red" },
      { key: "count", kind: "integer", minimum: 5, maximum: 1, value: 3 },
    ]) {
      expect((await create(bad)).status).toBe(400);
    }
  });

  it("edits what a setting is, unless a value it has would no longer fit", async () => {
    await create();
    await setValue("momentsPerDay", { channel: "dev", value: 20, revision: 1 });
    const tight = await send("PATCH", "/momentsPerDay", { maximum: 10, revision: 2 });
    expect(tight.status).toBe(409);
    expect(tight.body.error).toContain("dev is 20");
    const wide = await send("PATCH", "/momentsPerDay", {
      maximum: 20,
      description: "A day's Moments.",
      revision: 2,
    });
    expect(wide.body).toMatchObject({ maximum: 20, minimum: 1, description: "A day's Moments." });
  });

  it("clears a channel's own value, and deletes a setting with all of them", async () => {
    await create();
    await setValue("momentsPerDay", { channel: "dev", value: 20, revision: 1 });
    await setValue("momentsPerDay", { channel: "dev", value: null, revision: 2 });
    expect((await served("dev")).body.settings.momentsPerDay).toBe(3);
    expect((await send("DELETE", "/momentsPerDay?revision=3")).body.reason).toBe(
      "confirm_production",
    );
    expect((await send("DELETE", "/momentsPerDay?revision=3&confirm=prod")).status).toBe(204);
    expect((await served("prod")).body.settings).toEqual({});
    expect(await ctx.db.selectFrom("app_config").selectAll().execute()).toEqual([]);
  });

  it("is in the audit log and in the setting's own history, from what to what", async () => {
    await create();
    await setValue("momentsPerDay", { channel: "dev", value: 9, revision: 1 });
    await setValue("momentsPerDay", { value: 4, revision: 2, confirm: "prod" });
    await setValue("momentsPerDay", { value: 4, revision: 3, confirm: "prod" });
    const rows = await auditRows();
    expect(rows.map((row) => row.action)).toEqual([
      "setting.create",
      "setting.value",
      "setting.value",
    ]);
    expect(rows.every((row) => row.actor_user_id === owner.id)).toBe(true);
    expect(rows[1]?.details).toEqual({
      setting: "momentsPerDay",
      channel: "dev",
      from: null,
      to: 9,
    });
    expect(rows[2]?.details).toEqual({
      setting: "momentsPerDay",
      on: "default",
      from: 3,
      to: 4,
      production: "prod",
    });
    const history = await send("GET", "/momentsPerDay/history");
    expect(history.body).toHaveLength(3);
    expect(history.body[0]).toMatchObject({ action: "setting.value", by: "owner@acme.test" });
  });
});

describe("who may change a setting", () => {
  it("a viewer reads, a developer changes what is not production, an admin the rest", async () => {
    await create();
    const viewer = await member("viewer");
    const developer = await member("developer");
    expect((await send("GET", "", undefined, viewer.token)).status).toBe(200);
    const dev = { channel: "dev", value: 9, revision: 1 };
    expect((await setValue("momentsPerDay", dev, viewer.token)).status).toBe(403);
    expect((await setValue("momentsPerDay", dev, developer.token)).status).toBe(200);
    const prod = { value: 9, revision: 2, confirm: "prod" };
    expect((await setValue("momentsPerDay", prod, developer.token)).status).toBe(403);
    expect(
      (await send("PATCH", "/momentsPerDay", { maximum: 60, revision: 2 }, developer.token)).status,
    ).toBe(403);
    expect((await setValue("momentsPerDay", prod)).status).toBe(200);
  });

  it("nobody without a credential, and nobody from another app", async () => {
    await create();
    const stranger = await ctx.user("stranger@else.test");
    expect((await send("GET", "", undefined, stranger.token)).status).toBe(404);
    const anonymous = await ctx.request(`/api/apps/${app.id}/settings`);
    expect(anonymous.status).toBe(401);
  });
});

describe("the untyped entries that were there before", () => {
  const put = (entry: Record<string, unknown>) =>
    ctx.request(`/api/apps/${app.id}/config`, { method: "PUT", token: owner.token, json: entry });

  it("keep working, and giving one a type moves no channel", async () => {
    await put({ key: "limit", value: "3", value_type: "number" });
    await put({ key: "limit", value: "8", value_type: "number", environment: "dev" });
    await put({ key: "other", value: '{"a":1}', value_type: "json" });
    expect((await send("GET", "")).body.untyped).toHaveLength(3);
    const typed = await send("POST", "", { key: "limit", kind: "integer", value: 3 });
    expect(typed.status).toBe(200);
    expect(typed.body).toMatchObject({ default: 3, channels: { dev: 8 } });
    const list = await send("GET", "");
    expect(list.body.untyped.map((entry: { key: string }) => entry.key)).toEqual(["other"]);
    expect((await served("dev")).body.settings).toEqual({ limit: 8 });
  });

  it("are refused a type they do not fit", async () => {
    await put({ key: "limit", value: "many" });
    const refused = await send("POST", "", {
      key: "limit",
      kind: "integer",
      value: 3,
      confirm: "prod",
    });
    expect(refused.status).toBe(409);
    expect(refused.body.reason).toBe("value_does_not_fit");
  });

  it("cannot go around a typed setting", async () => {
    await create();
    const over = await put({ key: "momentsPerDay", value: "500", value_type: "number" });
    expect(over.status).toBe(409);
    const row = await ctx.db.selectFrom("app_config").select("id").executeTakeFirstOrThrow();
    const gone = await ctx.request(`/api/apps/${app.id}/config/${row.id}`, {
      method: "DELETE",
      token: owner.token,
    });
    expect(gone.status).toBe(409);
    expect((await served("prod")).body.settings.momentsPerDay).toBe(3);
  });
});

describe("a channel's own values", () => {
  it("follow it when it is renamed and leave with it when it is deleted", async () => {
    await create();
    await setValue("momentsPerDay", { channel: "dev", value: 9, revision: 1 });
    const path = `/api/dashboard/channels/${channels.dev?.id}`;
    await ctx.request(path, { method: "PUT", token: owner.token, json: { name: "nightly" } });
    expect((await served("nightly")).body.settings.momentsPerDay).toBe(9);
    expect((await served("dev")).body.settings.momentsPerDay).toBe(3);
    await ctx.request(path, { method: "DELETE", token: owner.token });
    expect((await served("nightly")).body.settings.momentsPerDay).toBe(3);
    expect((await send("GET", "")).body.settings[0].channels).toEqual({});
  });
});
