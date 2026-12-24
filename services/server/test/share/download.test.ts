import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { listActiveShareLinks } from "../../src/repositories/share-links";
import { createS3Storage } from "../../src/storage/s3";
import { BASE } from "../harness";
import { DAY_MS, pathOf, shareContext, type Link, type ShareContext } from "./support";

let share: ShareContext;

beforeEach(async () => {
  share = await shareContext();
});
afterEach(async () => {
  await share.ctx.close();
});

describe("what a link gives", () => {
  it("follows its channel, while a link to a build stays on it", async () => {
    const first = await share.upload("dev", "1.0.0", 1);
    const latest = await share.shareChannel();
    const fixed = (await share.send("POST", "", { target: "build", id: first.id })).body as Link;
    await share.upload("dev", "1.1.0", 2);
    expect((await share.open(latest)).html).toContain("1.1.0");
    expect((await share.open(fixed)).html).toContain("1.0.0");
  });

  it("is nothing while its channel serves nothing, is paused, or is closed to Android", async () => {
    const link = await share.shareChannel();
    expect(await share.open(link)).toMatchObject({ status: 404 });
    await share.upload("dev", "1.0.0", 1);
    expect((await share.open(link)).status).toBe(200);
    for (const closed of [{ paused: true }, { android_enabled: false }]) {
      await share.ctx.db
        .updateTable("channels")
        .set({ paused: false, android_enabled: true, ...closed })
        .where("id", "=", share.channels.dev!.id)
        .execute();
      const page = await share.open(link);
      expect(page.status).toBe(404);
      expect(page.html).toContain("Nothing to download right now");
      expect(page.html).not.toContain("Acme");
    }
  });

  it("is nothing once its build was deleted", async () => {
    const build = await share.upload("dev", "1.0.0", 1);
    await share.upload("dev", "1.1.0", 2);
    const link = (await share.send("POST", "", { target: "build", id: build.id })).body as Link;
    const removed = await share.ctx.request(`/api/natives/${build.id}`, {
      method: "DELETE",
      token: share.owner.token,
    });
    expect(removed.status).toBe(204);
    expect((await share.open(link)).status).toBe(404);
  });

  it("ends at its expiry, for the page and the download alike", async () => {
    await share.upload("dev", "1.0.0", 1);
    const link = await share.shareChannel("dev", 1);
    share.passTime(DAY_MS - 60_000);
    expect((await share.open(link)).status).toBe(200);
    share.passTime(DAY_MS + 60_000);
    const page = await share.open(link);
    expect(page.status).toBe(410);
    expect(page.html).toContain("This link has expired");
    expect((await share.ctx.request(`${pathOf(link)}/download`)).status).toBe(410);
    const { ctx, app } = share;
    expect(await listActiveShareLinks(ctx.db, app.id, ctx.deps.now())).toEqual([]);
  });

  it("ends the moment it is turned off, once in the audit log", async () => {
    await share.upload("dev", "1.0.0", 1);
    const link = await share.shareChannel();
    expect((await share.send("DELETE", `/${link.id}`)).status).toBe(204);
    expect((await share.send("DELETE", `/${link.id}`)).status).toBe(204);
    const page = await share.open(link);
    expect(page.status).toBe(410);
    expect(page.html).toContain("This link was turned off");
    expect((await share.ctx.request(`${pathOf(link)}/download`)).status).toBe(410);
    expect((await share.send("GET")).body.links).toEqual([]);
    const audited = await share.ctx.db
      .selectFrom("audit_log")
      .select("action")
      .where("target_type", "=", "share")
      .orderBy("id")
      .execute();
    expect(audited.map((row) => row.action)).toEqual(["share.create", "share.revoke"]);
  });
});

describe("the download", () => {
  it("goes through a short-lived signed address, under a name people recognise", async () => {
    await share.upload("dev", "1.4.2", 14);
    const link = await share.shareChannel();
    const redirect = await share.ctx.request(`${pathOf(link)}/download`);
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get("cache-control")).toBe("no-store");
    const location = redirect.headers.get("location")!;
    expect(location).toMatch(/^http:\/\/capuchoo\.test\/api\/artefacts\/.+[?&]exp=\d+&sig=/);
    const file = await share.ctx.request(location.slice(BASE.length));
    expect(file.status).toBe(200);
    expect(file.headers.get("content-disposition")).toBe(
      `attachment; filename="Acme-1.4.2.apk"; filename*=UTF-8''Acme-1.4.2.apk`,
    );
    const renamed = location.replace("Acme-1.4.2.apk", "Bank.apk");
    expect((await share.ctx.request(renamed.slice(BASE.length))).status).toBe(403);
    expect((await share.ctx.request(location.split("&name=")[0]!.slice(BASE.length))).status).toBe(
      403,
    );
    share.passTime(2 * 3_600_000);
    expect((await share.ctx.request(location.slice(BASE.length))).status).toBe(410);
  });

  it("is counted when someone downloads, not when a chat looks at the link", async () => {
    await share.upload("dev", "1.0.0", 1);
    const link = await share.shareChannel();
    await share.open(link);
    await share.ctx.request(`${pathOf(link)}/download`, { method: "HEAD" });
    expect((await share.send("GET")).body.links[0].downloads).toBe(0);
    await share.ctx.request(`${pathOf(link)}/download`);
    await share.ctx.request(`${pathOf(link)}/download`);
    expect((await share.send("GET")).body.links[0]).toMatchObject({ downloads: 2 });
  });

  it("asks an S3 store to save it under that name too", async () => {
    const storage = createS3Storage({
      endpoint: "https://objects.example.test",
      region: "auto",
      bucket: "artefacts",
      accessKeyId: "id",
      secretAccessKey: "secret",
    });
    const url = new URL(await storage.directUrl!("native/a.apk", 60, "Acme-1.4.2.apk"));
    expect(url.searchParams.get("X-Amz-Expires")).toBe("60");
    expect(url.searchParams.get("response-content-disposition")).toContain("Acme-1.4.2.apk");
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
  });
});
