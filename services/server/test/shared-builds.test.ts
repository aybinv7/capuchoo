import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createTestContext, fakeZip, seedApp, uploadForm, type TestContext } from "./harness";

const CERT = "a".repeat(64);
const OTHER_CERT = "b".repeat(64);

let ctx: TestContext;
let token: string;
let app: { id: string };
let channels: Record<string, { id: string; name: string }>;

beforeEach(async () => {
  ctx = await createTestContext();
  ({ token } = await ctx.user("owner@acme.test"));
  ({ app, channels } = await seedApp(ctx, token));
});
afterEach(async () => {
  await ctx.close();
});

function publishNative(channel: string, code: number, fields: Record<string, string> = {}) {
  return ctx.request("/api/admin/native-upload", {
    method: "POST",
    token,
    body: uploadForm(
      {
        app_id: "com.acme.app",
        channel,
        flavour: channel,
        platform: "android",
        version_name: `1.0.${code}`,
        version_code: String(code),
        signing_cert_sha256: CERT,
        ...fields,
      },
      fakeZip(`${channel}-${code}`),
      "app.apk",
    ),
  });
}

function publishBundle(channel: string, version: string, fields: Record<string, string> = {}) {
  return ctx.request("/api/admin/upload", {
    method: "POST",
    token,
    body: uploadForm(
      {
        app_id: "com.acme.app",
        channel,
        flavour: channel,
        platform: "android",
        version_name: version,
        ...fields,
      },
      fakeZip(version),
    ),
  });
}

const share = (on: boolean) =>
  ctx.request(`/api/apps/${app.id}`, { method: "PUT", token, json: { shared_builds: on } });

const point = (channel: string, json: Record<string, unknown>) =>
  ctx.request(`/api/channels/${channels[channel]!.id}/point`, { method: "POST", token, json });

async function nativeId(response: Response): Promise<string> {
  expect(response.status).toBe(201);
  return (await response.json()).native.id;
}

async function bundleId(response: Response): Promise<string> {
  expect(response.status).toBe(201);
  return (await response.json()).bundle.id;
}

describe("the setting", () => {
  it("is off for every app, and numbers from above every build when turned on", async () => {
    const before = await (await ctx.request(`/api/apps/${app.id}`, { token })).json();
    expect(before.shared_builds_from).toBeNull();

    await publishNative("dev", 45);
    await publishNative("prod", 12);
    const on = await share(true);
    expect(on.status).toBe(200);
    expect((await on.json()).shared_builds_from).toBe(46);

    await publishNative("dev", 46);
    expect((await (await share(true)).json()).shared_builds_from).toBe(46);
    expect((await (await share(false)).json()).shared_builds_from).toBeNull();
    expect((await (await share(true)).json()).shared_builds_from).toBe(47);
  });

  it("is refused while a flavour has its own application id, and keeps that from happening", async () => {
    const register = (bundle_id: string, flavour: string | null) =>
      ctx.request(`/api/apps/${app.id}/identifiers`, {
        method: "POST",
        token,
        json: { bundle_id, flavour },
      });
    await register("com.acme.app.dev", "dev");
    const refused = await share(true);
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({
      reason: "separate_apps",
      error: expect.stringContaining("com.acme.app.dev belongs to one flavour"),
    });

    await ctx.request(`/api/apps/${app.id}/identifiers/com.acme.app.dev`, {
      method: "DELETE",
      token,
    });
    expect((await share(true)).status).toBe(200);
    expect((await register("com.acme.app.dev", "dev")).status).toBe(409);
    expect((await register("com.acme.other", null)).status).toBe(201);
  });

  it("belongs to the app's admins and is written to the audit log", async () => {
    const developer = await ctx.user("dev@acme.test");
    await ctx.request(`/api/apps/${app.id}/permissions`, {
      method: "POST",
      token,
      json: { email: "dev@acme.test", role: "developer" },
    });
    const refused = await ctx.request(`/api/apps/${app.id}`, {
      method: "PUT",
      token: developer.token,
      json: { shared_builds: true },
    });
    expect(refused.status).toBe(403);

    await share(true);
    const row = await ctx.db
      .selectFrom("audit_log")
      .select("details")
      .where("action", "=", "app.update")
      .executeTakeFirstOrThrow();
    expect(row.details).toMatchObject({ shared_builds: true, shared_builds_from: 1 });
  });
});

describe("moving a native build between channels", () => {
  it("keeps today's refusal while the setting is off", async () => {
    const build = await nativeId(await publishNative("dev", 45));
    const refused = await point("prod", { native_id: build });
    expect(refused.status).toBe(409);
    expect((await refused.json()).reason).toBe("flavour-mismatch");
  });

  it("carries one build from dev to staging to prod", async () => {
    await publishNative("prod", 12);
    await share(true);
    const build = await nativeId(await publishNative("dev", 13));
    for (const channel of ["staging", "prod"]) {
      const moved = await point(channel, { native_id: build });
      expect(moved.status).toBe(200);
      expect((await moved.json()).current_native_id).toBe(build);
    }
  });

  it("finds it by number from another channel", async () => {
    await share(true);
    const build = await nativeId(await publishNative("dev", 13));
    const moved = await point("prod", { version_code: 13 });
    expect((await moved.json()).current_native_id).toBe(build);
  });

  it("refuses a build numbered before the setting, and one signed with another certificate", async () => {
    const old = await nativeId(await publishNative("dev", 45));
    await publishNative("prod", 12);
    await share(true);
    expect((await (await point("prod", { native_id: old })).json()).reason).toBe(
      "before-shared-numbers",
    );

    const foreign = await nativeId(
      await publishNative("dev", 46, {
        signing_cert_sha256: OTHER_CERT,
        allow_cert_change: "true",
      }),
    );
    expect((await (await point("prod", { native_id: foreign })).json()).reason).toBe(
      "signed-differently",
    );
  });

  it("asks a dev build to carry production's certificate from the first shared build", async () => {
    await publishNative("dev", 45, { signing_cert_sha256: OTHER_CERT });
    await publishNative("prod", 12);
    await share(true);
    const refused = await publishNative("dev", 46, { signing_cert_sha256: OTHER_CERT });
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({
      reason: "certificate_changed",
      error: expect.stringContaining("build 12 (prod)"),
    });
    expect((await publishNative("dev", 46)).status).toBe(201);
  });

  it("rolls a channel back only to what it served", async () => {
    await share(true);
    const first = await nativeId(await publishNative("dev", 1));
    const skipped = await nativeId(await publishNative("dev", 2));
    const last = await nativeId(await publishNative("dev", 3));
    await point("prod", { native_id: first });
    await point("prod", { native_id: last });

    const never = await point("prod", { native_id: skipped, rollback: true });
    expect((await never.json()).reason).toBe("never-served-here");
    expect((await point("prod", { native_id: first, rollback: true })).status).toBe(200);
  });

  it("keeps production's role for a promoted build, moving it or editing it", async () => {
    await share(true);
    const developer = await ctx.user("dev@acme.test");
    await ctx.request(`/api/apps/${app.id}`, {
      method: "PUT",
      token,
      json: { prod_role: "admin" },
    });
    await ctx.request(`/api/apps/${app.id}/permissions`, {
      method: "POST",
      token,
      json: { email: "dev@acme.test", role: "developer" },
    });
    const build = await nativeId(await publishNative("dev", 1));
    const edit = () =>
      ctx.request(`/api/natives/${build}`, {
        method: "PATCH",
        token: developer.token,
        json: { required: true },
      });
    expect((await edit()).status).toBe(200);

    const refused = await ctx.request(`/api/channels/${channels.prod!.id}/point`, {
      method: "POST",
      token: developer.token,
      json: { native_id: build },
    });
    expect(refused.status).toBe(403);
    await point("prod", { native_id: build });
    expect((await edit()).status).toBe(403);
  });
});

describe("moving a bundle between channels", () => {
  it("moves with the native build its minimum names, and not before it", async () => {
    await publishNative("prod", 12);
    await share(true);
    const native = await nativeId(await publishNative("dev", 13));
    const bundle = await bundleId(
      await publishBundle("dev", "1.1.0-dev.1", { min_update_version: "13" }),
    );
    expect((await (await point("prod", { bundle_id: bundle })).json()).reason).toBe("native-gate");

    const together = await point("prod", { bundle_id: bundle, native_id: native });
    expect(together.status).toBe(200);
    expect(await together.json()).toMatchObject({
      current_bundle_id: bundle,
      current_native_id: native,
    });
  });

  it("refuses a minimum counted before the shared numbers, though the channel is past it", async () => {
    await publishNative("dev", 40);
    await publishNative("prod", 45);
    const bundle = await bundleId(
      await publishBundle("dev", "1.1.0-dev.1", { min_update_version: "40" }),
    );
    await share(true);
    const refused = await point("prod", { bundle_id: bundle });
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({
      reason: "before-shared-numbers",
      error: expect.stringContaining("--min-native 46"),
    });
  });

  it("moves one without a minimum", async () => {
    await share(true);
    const bundle = await bundleId(await publishBundle("dev", "1.1.0-dev.1"));
    expect((await point("prod", { bundle_id: bundle })).status).toBe(200);
  });
});

describe("numbering", () => {
  it("counts each flavour alone while the setting is off", async () => {
    expect((await publishNative("dev", 7)).status).toBe(201);
    expect((await publishNative("prod", 7)).status).toBe(201);
    expect((await publishNative("prod", 7)).status).toBe(409);
  });

  it("counts every flavour together once it is on, and names the next number", async () => {
    await publishNative("dev", 45);
    await share(true);
    const low = await publishNative("prod", 13);
    expect(low.status).toBe(409);
    expect(await low.json()).toMatchObject({
      reason: "below_shared_numbers",
      error: expect.stringContaining("Publish it as 46 or higher"),
    });

    expect((await publishNative("dev", 46)).status).toBe(201);
    const taken = await publishNative("prod", 46);
    expect(taken.status).toBe(409);
    expect(await taken.json()).toMatchObject({
      reason: "version_exists",
      error: expect.stringContaining("The next number is 47"),
    });
    expect((await publishNative("prod", 47)).status).toBe(201);
  });

  it("gives a number to one of two uploads that race for it", async () => {
    await share(true);
    const results = await Promise.all([publishNative("dev", 1), publishNative("prod", 1)]);
    expect(results.map((response) => response.status).sort((a, b) => a - b)).toEqual([201, 409]);
  });

  it("keeps a shared number taken after the setting is turned off", async () => {
    await share(true);
    await publishNative("dev", 1);
    await share(false);
    expect((await publishNative("prod", 1)).status).toBe(409);
    expect((await publishNative("prod", 2)).status).toBe(201);
    expect((await publishNative("staging", 2)).status).toBe(201);
  });
});

describe("a channel that refuses dev builds", () => {
  const check = async (body: Record<string, unknown>) =>
    (
      await ctx.request("/api/update", {
        method: "POST",
        json: {
          app_id: "com.acme.app",
          device_id: "phone-1",
          platform: "android",
          version_name: "builtin",
          version_code: "13",
          is_prod: false,
          defaultChannel: "prod",
          ...body,
        },
      })
    ).json();

  beforeEach(async () => {
    await share(true);
    const closed = await ctx.request(`/api/channels/${channels.prod!.id}`, {
      method: "PUT",
      token,
      json: { allow_dev: false },
    });
    expect(closed.status).toBe(200);
  });

  it("serves a phone that runs a build promoted to it", async () => {
    const native = await nativeId(await publishNative("dev", 13));
    const first = await bundleId(await publishBundle("dev", "1.1.0"));
    await point("prod", { native_id: native, bundle_id: first });
    expect((await check({})).version).toBe("1.1.0");

    const next = await bundleId(await publishBundle("dev", "1.2.0"));
    await point("prod", { bundle_id: next });
    expect((await check({ version_name: "1.1.0" })).version).toBe("1.2.0");
  });

  it("still refuses a dev build it never served", async () => {
    await publishNative("dev", 13);
    await publishBundle("prod", "1.1.0");
    expect(await check({})).toMatchObject({ kind: "blocked" });
    expect(await check({ version_name: "1.0.9-dev.1" })).toMatchObject({ kind: "blocked" });
  });
});

describe("the catalog", () => {
  it("says whether the app's channels share builds", async () => {
    const catalog = async () =>
      (await ctx.request(`/api/apps/${app.id}/artefacts`, { token })).json();
    expect((await catalog()).shared_builds_from).toBeNull();
    await share(true);
    expect((await catalog()).shared_builds_from).toBe(1);
  });
});
