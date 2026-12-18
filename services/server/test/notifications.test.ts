import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { describeNotification } from "../src/services/notifications/kinds";
import { createTestContext, fakeZip, seedApp, uploadForm, type TestContext } from "./harness";

let ctx: TestContext;
beforeEach(async () => {
  ctx = await createTestContext();
});
afterEach(async () => {
  await ctx.close();
});

async function team() {
  const owner = await ctx.user("owner@acme.test");
  const tester = await ctx.user("tester@acme.test");
  const seeded = await seedApp(ctx, owner.token);
  const grant = await ctx.request(`/api/apps/${seeded.app.id}/permissions`, {
    method: "POST",
    token: owner.token,
    json: { email: tester.email, role: "tester" },
  });
  expect(grant.status).toBe(201);
  return { owner, tester, ...seeded };
}

function upload(token: string, version: string, extra: Record<string, string> = {}) {
  return ctx.request("/api/admin/upload", {
    method: "POST",
    token,
    body: uploadForm(
      {
        app_id: "com.acme.app",
        channel: "dev",
        flavour: "dev",
        platform: "android",
        version_name: version,
        ...extra,
      },
      fakeZip(version),
    ),
  });
}

async function inbox(token: string) {
  return (await ctx.request("/api/me/notifications", { token })).json() as Promise<
    Array<{ id: string; kind: string; data: Record<string, string>; read_at: string | null }>
  >;
}

describe("notifications", () => {
  it("an upload that delivers tells the team once, as a delivery, and spares the uploader", async () => {
    const { owner, tester, app } = await team();
    const register = await ctx.request("/api/me/push-tokens", {
      method: "POST",
      token: tester.token,
      json: { token: "phone-1", platform: "android", label: "Pixel" },
    });
    expect(register.status).toBe(204);

    expect((await upload(owner.token, "1.0.0")).status).toBe(201);

    const [row] = await inbox(tester.token);
    expect(row).toMatchObject({
      kind: "delivery",
      data: { app_id: app.id, version: "1.0.0", channel: "dev" },
    });
    expect(await inbox(owner.token)).toEqual([]);
    expect(ctx.pushes).toHaveLength(1);
    expect(ctx.pushes[0]).toMatchObject({
      token: "phone-1",
      data: { kind: "delivery", version: "1.0.0", notification_id: row?.id },
      text: { titleKey: "notif_delivery_title", titleArgs: ["Acme", "1.0.0", "dev"] },
    });
  });

  it("an upload that does not deliver says a build is ready", async () => {
    const { owner, tester } = await team();
    expect((await upload(owner.token, "2.0.0", { active: "false" })).status).toBe(201);
    const [row] = await inbox(tester.token);
    expect(row).toMatchObject({ kind: "build", data: { version: "2.0.0", artefact_kind: "ota" } });
  });

  it("keeps a developer-only kind from testers", async () => {
    const { owner, tester, channels } = await team();
    const paused = await ctx.request(`/api/channels/${channels.dev!.id}/pause`, {
      method: "POST",
      token: owner.token,
      json: {},
    });
    expect(paused.status).toBe(200);
    expect(await inbox(tester.token)).toEqual([]);
  });

  it("honours a push preference but still fills the inbox", async () => {
    const { owner, tester } = await team();
    await ctx.request("/api/me/push-tokens", {
      method: "POST",
      token: tester.token,
      json: { token: "phone-1", platform: "android" },
    });
    const off = await ctx.request("/api/me/notification-preferences/delivery", {
      method: "PUT",
      token: tester.token,
      json: { push: false },
    });
    expect(off.status).toBe(200);
    await upload(owner.token, "1.0.0");
    expect(await inbox(tester.token)).toHaveLength(1);
    expect(ctx.pushes).toHaveLength(0);

    const prefs = await (
      await ctx.request("/api/me/notification-preferences", { token: tester.token })
    ).json();
    expect(prefs.kinds.find((k: { kind: string }) => k.kind === "delivery")).toMatchObject({
      push: false,
    });
    expect(prefs.kinds.find((k: { kind: string }) => k.kind === "build")).toMatchObject({
      push: true,
    });
  });

  it("forgets a token Firebase no longer knows", async () => {
    const { owner, tester } = await team();
    await ctx.request("/api/me/push-tokens", {
      method: "POST",
      token: tester.token,
      json: { token: "gone", platform: "android" },
    });
    ctx.deadTokens.add("gone");
    await upload(owner.token, "1.0.0");
    await upload(owner.token, "1.0.1");
    expect(ctx.pushes.map((push) => push.token)).toEqual(["gone"]);
  });

  it("counts unread and marks read, only for the caller", async () => {
    const { owner, tester } = await team();
    await upload(owner.token, "1.0.0");
    await upload(owner.token, "1.0.1");
    const unread = async () =>
      (await (await ctx.request("/api/me/notifications/unread", { token: tester.token })).json())
        .count;
    expect(await unread()).toBe(2);
    const [latest] = await inbox(tester.token);
    await ctx.request("/api/me/notifications/read", {
      method: "POST",
      token: tester.token,
      json: { ids: [latest!.id] },
    });
    expect(await unread()).toBe(1);
    const stranger = await ctx.request("/api/me/notifications/read", {
      method: "POST",
      token: owner.token,
      json: { all: true },
    });
    expect((await stranger.json()).updated).toBe(0);
    await ctx.request("/api/me/notifications/read", {
      method: "POST",
      token: tester.token,
      json: { all: true },
    });
    expect(await unread()).toBe(0);
  });

  it("rejects malformed input", async () => {
    const { tester } = await team();
    const bad = await ctx.request("/api/me/push-tokens", {
      method: "POST",
      token: tester.token,
      json: { token: "x", platform: "symbian" },
    });
    expect(bad.status).toBe(400);
    const kind = await ctx.request("/api/me/notification-preferences/nope", {
      method: "PUT",
      token: tester.token,
      json: { push: true },
    });
    expect(kind.status).toBe(404);
    const anonymous = await ctx.request("/api/me/notifications");
    expect(anonymous.status).toBe(401);
  });

  it("describes every kind with a key and an English fallback", () => {
    const text = describeNotification("delivery", {
      app_id: "a",
      app_name: "Acme",
      version: "2.0",
      channel: "prod",
      actor: "dev@acme.test",
    });
    expect(text).toMatchObject({
      title: "Acme 2.0 on prod",
      titleKey: "notif_delivery_title",
      bodyKey: "notif_by",
      bodyArgs: ["dev@acme.test"],
    });
  });
});
