import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { readShareToken, shareToken } from "../../src/services/share-links/token";
import { seedApp } from "../harness";
import { DAY_MS, pathOf, shareContext, type Link, type ShareContext } from "./support";

describe("a share token", () => {
  const secret = "one-server-secret-that-is-long-enough";
  const id = "0b8f5c1e-3a52-4d0c-9f7e-6d2f1a4b8c90";

  it("carries its link's id and is the same every time", () => {
    const token = shareToken(secret, id);
    expect(token).toMatch(/^[A-Za-z0-9_-]{44}$/);
    expect(shareToken(secret, id)).toBe(token);
    expect(readShareToken(secret, token)).toBe(id);
  });

  it("is refused when altered, cut short, or made by another server", () => {
    const token = shareToken(secret, id);
    const altered = `${token[0] === "A" ? "B" : "A"}${token.slice(1)}`;
    for (const wrong of [altered, token.slice(0, 43), `${token}A`, "", "../etc/passwd"])
      expect(readShareToken(secret, wrong)).toBeNull();
    expect(readShareToken("another-server-secret-long-enough-0", token)).toBeNull();
  });
});

let share: ShareContext;

beforeEach(async () => {
  share = await shareContext();
});
afterEach(async () => {
  await share.ctx.close();
});

describe("making a link", () => {
  it("records who made it and until when, and keeps nothing that opens it", async () => {
    await share.upload("dev", "1.4.2", 14);
    const link = await share.shareChannel("dev", 30);
    expect(link).toMatchObject({
      target: "channel",
      channel_name: "dev",
      version_name: "1.4.2",
      environment: "dev",
      created_by: "owner@acme.test",
      downloads: 0,
    });
    expect(Date.parse(link.expires_at) - share.ctx.deps.now().getTime()).toBe(30 * DAY_MS);
    const token = pathOf(link).split("/").at(-1)!;
    const stored = await share.ctx.db.selectFrom("share_links").selectAll().execute();
    const audited = await share.ctx.db
      .selectFrom("audit_log")
      .selectAll()
      .where("target_type", "=", "share")
      .execute();
    expect(audited).toHaveLength(1);
    expect(audited[0]).toMatchObject({ action: "share.create", actor_user_id: share.owner.id });
    expect(JSON.stringify([stored, audited])).not.toContain(token);
    expect((await share.send("GET")).body.links).toEqual([link]);
  });

  it("refuses what is not whole days in range, another app's build, and an iOS build", async () => {
    const build = await share.upload("dev", "1.0.0", 1);
    for (const days of [0, 91, 1.5, "7"])
      expect(
        (await share.send("POST", "", { target: "build", id: build.id, expires_in_days: days }))
          .body.reason,
      ).toBe("invalid_duration");
    expect((await share.send("POST", "", { target: "app", id: build.id })).body.reason).toBe(
      "invalid_target",
    );
    const other = await seedApp(share.ctx, share.owner.token, "com.other.app");
    expect(
      (await share.send("POST", "", { target: "channel", id: other.channels.dev!.id })).status,
    ).toBe(404);
    expect((await share.send("POST", "", { target: "channel", id: "not-an-id" })).status).toBe(404);
    await share.ctx.db
      .updateTable("native_builds")
      .set({ platform: "ios" })
      .where("id", "=", build.id)
      .execute();
    expect((await share.send("POST", "", { target: "build", id: build.id })).body.reason).toBe(
      "not_android",
    );
  });

  it("stops at a number of active links a list can still show", async () => {
    await share.ctx.db
      .insertInto("share_links")
      .values(
        Array.from({ length: 100 }, () => ({
          app_id: share.app.id,
          channel_id: share.channels.dev!.id,
          native_id: null,
          created_by: share.owner.id,
          expires_at: new Date(Date.now() + DAY_MS),
          revoked_at: null,
          last_download_at: null,
        })),
      )
      .execute();
    const refused = await share.send("POST", "", { target: "channel", id: share.channels.dev!.id });
    expect(refused).toMatchObject({ status: 409, body: { reason: "too_many_links" } });
  });
});

describe("who may share", () => {
  it("is a developer, and for production whoever may deliver to production", async () => {
    const tester = await share.member("tester");
    const developer = await share.member("developer");
    const dev = { target: "channel", id: share.channels.dev!.id };
    const prod = { target: "channel", id: share.channels.prod!.id };
    expect((await share.send("POST", "", dev, tester.token)).status).toBe(403);
    expect((await share.send("GET", "", undefined, tester.token)).status).toBe(403);
    expect((await share.send("POST", "", dev, developer.token)).status).toBe(201);
    expect((await share.send("POST", "", prod, developer.token)).status).toBe(403);
    const build = await share.upload("prod", "2.0.0", 20);
    expect(
      (await share.send("POST", "", { target: "build", id: build.id }, developer.token)).status,
    ).toBe(403);
    await share.ctx.request(`/api/apps/${share.app.id}`, {
      method: "PUT",
      token: share.owner.token,
      json: { prod_role: "developer" },
    });
    expect((await share.send("POST", "", prod, developer.token)).status).toBe(201);
  });

  it("sees a link it could not have made, without its address, and can still turn it off", async () => {
    const developer = await share.member("developer");
    const link = await share.shareChannel("prod");
    const seen = (await share.send("GET", "", undefined, developer.token)).body.links as Link[];
    expect(seen).toEqual([{ ...link, url: null }]);
    expect((await share.send("DELETE", `/${link.id}`, undefined, developer.token)).status).toBe(
      204,
    );
    expect((await share.open(link)).status).toBe(410);
  });

  it("does not reach another organization's links", async () => {
    const link = await share.shareChannel();
    const stranger = await share.ctx.user("stranger@other.test");
    expect((await share.send("GET", "", undefined, stranger.token)).status).toBe(404);
    expect((await share.send("DELETE", `/${link.id}`, undefined, stranger.token)).status).toBe(404);
    const other = await seedApp(share.ctx, stranger.token, "com.other.app");
    const crossed = await share.ctx.request(`/api/apps/${other.app.id}/share-links/${link.id}`, {
      method: "DELETE",
      token: stranger.token,
    });
    expect(crossed.status).toBe(404);
    expect((await share.open(link)).status).not.toBe(410);
  });
});
