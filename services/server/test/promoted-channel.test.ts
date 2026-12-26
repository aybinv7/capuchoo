import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createTestContext, fakeZip, seedApp, uploadForm, type TestContext } from "./harness";

const CERT = "a".repeat(64);
const PHONE = "b".repeat(64);

let ctx: TestContext;
let token: string;
let app: { id: string };
let channels: Record<string, { id: string; name: string }>;

beforeEach(async () => {
  ctx = await createTestContext();
  ({ token } = await ctx.user("owner@acme.test"));
  ({ app, channels } = await seedApp(ctx, token));
  await ctx.request(`/api/apps/${app.id}`, { method: "PUT", token, json: { shared_builds: true } });
});
afterEach(async () => {
  await ctx.close();
});

async function publishNative(channel: string, code: number): Promise<string> {
  const response = await ctx.request("/api/admin/native-upload", {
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
      },
      fakeZip(`${channel}-${code}`),
      "app.apk",
    ),
  });
  expect(response.status).toBe(201);
  return (await response.json()).native.id;
}

async function publishBundle(channel: string, version: string): Promise<string> {
  const response = await ctx.request("/api/admin/upload", {
    method: "POST",
    token,
    body: uploadForm(
      {
        app_id: "com.acme.app",
        channel,
        flavour: channel,
        platform: "android",
        version_name: version,
      },
      fakeZip(version),
    ),
  });
  expect(response.status).toBe(201);
  return (await response.json()).bundle.id;
}

async function promote(channel: string, json: { native_id?: string; bundle_id?: string }) {
  const response = await ctx.request(`/api/channels/${channels[channel]!.id}/point`, {
    method: "POST",
    token,
    json,
  });
  expect(response.status).toBe(200);
}

/** One launch of a phone; answers with the channel that served it. */
async function launch(
  deviceId: string,
  running: { code: number; bundle?: string; says?: string | null; key?: string },
): Promise<string | undefined> {
  const response = await ctx.request("/api/update", {
    method: "POST",
    json: {
      app_id: "com.acme.app",
      device_id: deviceId,
      platform: "android",
      version_name: running.bundle ?? "builtin",
      version_code: String(running.code),
      ...(running.says === null ? {} : { defaultChannel: running.says ?? "dev" }),
      ...(running.key ? { stableKey: running.key } : {}),
    },
  });
  expect(response.status).toBe(200);
  return (await response.json()).served_channel;
}

async function device(deviceId: string) {
  const response = await ctx.request(`/api/apps/${app.id}/devices`, { token });
  const { devices } = await response.json();
  return devices.find((row: { device_id: string }) => row.device_id === deviceId);
}

const assign = async (deviceId: string, channelId: string | null) =>
  ctx.request(`/api/devices/${(await device(deviceId)).id}/channel`, {
    method: "PUT",
    token,
    json: { channel_id: channelId },
  });

describe("a phone the server knows", () => {
  it("stays on prod after installing the build promoted there", async () => {
    await publishNative("prod", 1);
    expect(await launch("customer", { code: 1, says: "prod" })).toBe("prod");

    const build = await publishNative("dev", 2);
    await promote("staging", { native_id: build });
    await promote("prod", { native_id: build });

    expect(await launch("customer", { code: 2 })).toBe("prod");
    expect(await device("customer")).toMatchObject({
      channel_id: channels.prod!.id,
      followed_channel_id: channels.prod!.id,
      reported_channel: "dev",
    });
  });

  it("stays on dev when it tested the build before it reached prod", async () => {
    const build = await publishNative("dev", 1);
    expect(await launch("tester", { code: 1 })).toBe("dev");
    await promote("prod", { native_id: build });
    expect(await launch("tester", { code: 1 })).toBe("dev");
  });

  it("stays on prod over the air, whichever of the two parts was promoted", async () => {
    await publishNative("prod", 1);
    await launch("customer", { code: 1, says: "prod" });
    const bundle = await publishBundle("dev", "1.1.0");
    await promote("prod", { bundle_id: bundle });
    expect(await launch("customer", { code: 1, bundle: "1.1.0" })).toBe("prod");

    await publishBundle("prod", "1.2.0");
    expect(await launch("customer", { code: 1, bundle: "1.2.0", says: "prod" })).toBe("prod");
  });

  it("keeps its channel after prod moved on from the build, or was rolled back", async () => {
    const first = await publishNative("dev", 1);
    await promote("prod", { native_id: first });
    await launch("customer", { code: 1 });
    await promote("prod", { native_id: await publishNative("dev", 2) });
    expect(await launch("customer", { code: 1 })).toBe("prod");
  });

  it("keeps its channel through a reinstall", async () => {
    const build = await publishNative("dev", 1);
    await launch("tester", { code: 1, key: PHONE });
    await promote("prod", { native_id: build });
    expect(await launch("tester-again", { code: 1, key: PHONE })).toBe("dev");
  });
});

describe("a phone never seen before", () => {
  it("joins the furthest channel that served the build", async () => {
    const build = await publishNative("dev", 1);
    expect(await launch("first", { code: 1 })).toBe("dev");
    await promote("staging", { native_id: build });
    expect(await launch("second", { code: 1 })).toBe("staging");
    await promote("prod", { native_id: build });
    expect(await launch("third", { code: 1 })).toBe("prod");
  });

  it("follows dev for a build that only dev served, though an older one was promoted", async () => {
    await promote("prod", { native_id: await publishNative("dev", 1) });
    await publishNative("dev", 2);
    expect(await launch("tester", { code: 2 })).toBe("dev");
  });

  it("is served when its build names a channel the app no longer has", async () => {
    await promote("prod", { native_id: await publishNative("dev", 1) });
    expect(await launch("customer", { code: 1, says: "gone" })).toBe("prod");
  });

  it("is left on the channel it asks for when that is not the one its build was made for", async () => {
    await promote("prod", { native_id: await publishNative("dev", 1) });
    expect(await launch("tester", { code: 1, says: "staging" })).toBe("staging");
  });
});

describe("a phone somebody moved", () => {
  it("goes back to the channel it followed once the assignment is cleared", async () => {
    const build = await publishNative("dev", 1);
    await promote("staging", { native_id: build });
    await promote("prod", { native_id: build });
    await launch("customer", { code: 1 });

    await assign("customer", channels.staging!.id);
    expect(await launch("customer", { code: 1 })).toBe("staging");
    expect((await device("customer")).followed_channel_id).toBe(channels.prod!.id);

    await assign("customer", null);
    expect(await launch("customer", { code: 1 })).toBe("prod");
  });

  it("goes back even while it still runs a bundle only dev served", async () => {
    await promote("prod", { native_id: await publishNative("dev", 1) });
    await launch("customer", { code: 1 });
    await publishBundle("dev", "1.1.0-dev.1");
    await assign("customer", channels.dev!.id);
    await launch("customer", { code: 1 });

    await assign("customer", null);
    expect(await launch("customer", { code: 1, bundle: "1.1.0-dev.1" })).toBe("prod");
  });

  it("goes back when it clears the choice it made itself", async () => {
    await ctx.request(`/api/channels/${channels.dev!.id}`, {
      method: "PUT",
      token,
      json: { allow_device_self_set: true },
    });
    await promote("prod", { native_id: await publishNative("dev", 1) });
    await launch("customer", { code: 1 });
    const identity = { app_id: "com.acme.app", device_id: "customer", platform: "android" };
    await ctx.request("/api/channel_self", {
      method: "POST",
      json: { ...identity, channel: "dev" },
    });
    expect(await launch("customer", { code: 1 })).toBe("dev");

    await ctx.request(`/api/channel_self?${new URLSearchParams(identity).toString()}`, {
      method: "DELETE",
    });
    expect(await launch("customer", { code: 1 })).toBe("prod");
  });
});

describe("an app that never promoted a build", () => {
  it("follows what each build reports, as before", async () => {
    await publishNative("prod", 1);
    await publishNative("dev", 2);
    expect(await launch("phone", { code: 1, says: "prod" })).toBe("prod");
    expect(await launch("phone", { code: 2 })).toBe("dev");
    expect(await launch("phone", { code: 1, says: "prod" })).toBe("prod");
    expect(await launch("quiet", { code: 1, says: null })).toBeUndefined();
  });
});

describe("recording rules", () => {
  it("are the ones of the channel the phone follows, for the phone and for the dashboard", async () => {
    await promote("prod", { native_id: await publishNative("dev", 1) });
    await launch("customer", { code: 1 });
    for (const [name, mode] of [
      ["dev", "session"],
      ["prod", "buffer"],
    ] as const) {
      const saved = await ctx.request(`/api/apps/${app.id}/recording-rules`, {
        method: "PUT",
        token,
        json: { scope: "channel", channel_id: channels[name]!.id, policy: { mode } },
      });
      expect(saved.status).toBe(200);
    }

    const asked = await ctx.request("/api/recording/policy", {
      method: "POST",
      json: {
        appId: "com.acme.app",
        deviceId: "customer",
        platform: "android",
        versionName: "builtin",
        versionCode: 1,
        channel: "dev",
      },
    });
    expect((await asked.json()).policy.mode).toBe("buffer");

    const shown = await ctx.request(
      `/api/devices/${(await device("customer")).id}/recording-policy`,
      { token },
    );
    expect((await shown.json()).policy.mode).toBe("buffer");
  });
});
