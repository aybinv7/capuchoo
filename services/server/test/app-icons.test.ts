import { sql } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { BASE, createTestContext, seedApp, type TestContext } from "./harness";

let ctx: TestContext;
let owner: { id: string; token: string; email: string };
let appId: string;

beforeEach(async () => {
  ctx = await createTestContext();
  owner = await ctx.user("owner@acme.test");
  appId = (await seedApp(ctx, owner.token)).app.id;
});
afterEach(async () => {
  await ctx.close();
});

const be32 = (value: number) => [
  (value >>> 24) & 0xff,
  (value >>> 16) & 0xff,
  (value >>> 8) & 0xff,
  value & 0xff,
];

/** A PNG header with the given dimensions; the server reads nothing past IHDR. */
function png(width: number, height: number, seed = 0): Uint8Array {
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...be32(13),
    0x49,
    0x48,
    0x44,
    0x52,
    ...be32(width),
    ...be32(height),
    8,
    6,
    0,
    0,
    0,
    0,
    0,
    0,
    seed,
    ...be32(2),
    0x49,
    0x44,
    0x41,
    0x54,
    seed,
    seed,
    0,
    0,
    0,
    0,
  ]);
}

function upload(body: Uint8Array | string, options: { token?: string; source?: string } = {}) {
  const query = options.source ? `?source=${options.source}` : "";
  return ctx.request(`/api/apps/${appId}/icon${query}`, {
    method: "PUT",
    token: options.token ?? owner.token,
    body: body as BodyInit,
    headers: { "content-type": "application/octet-stream" },
  });
}

async function storedIcons(): Promise<number> {
  const result = await sql<{
    count: number;
  }>`SELECT count(*)::int AS count FROM blobs WHERE key LIKE 'app-icons/%'`.execute(ctx.db);
  return result.rows[0]!.count;
}

const pathOf = (url: string) => url.slice(BASE.length);

describe("app icons", () => {
  it("are uploaded by an admin and served publicly under their hash", async () => {
    const bytes = png(512, 512);
    const response = await upload(bytes);
    expect(response.status).toBe(200);
    const app = await response.json();
    expect(app.changed).toBe(true);
    expect(app.icon_source).toBe("dashboard");
    expect(app.icon_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(app.icon_url).toBe(`${BASE}/api/apps/${appId}/icon?v=${app.icon_sha256.slice(0, 16)}`);

    const served = await ctx.request(pathOf(app.icon_url));
    expect(served.status).toBe(200);
    expect(served.headers.get("content-type")).toBe("image/png");
    expect(served.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(served.headers.get("cross-origin-resource-policy")).toBe("cross-origin");
    expect(served.headers.get("etag")).toBe(`"${app.icon_sha256}"`);
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(bytes);

    const listed = await (await ctx.request("/api/apps", { token: owner.token })).json();
    expect(listed[0].icon_url).toBe(app.icon_url);
    const me = await (await ctx.request("/api/auth/me", { token: owner.token })).json();
    expect(me.apps[0].icon_url).toBe(app.icon_url);
  });

  it("need a member's credential without the current hash, and answer 304 to a matching ETag", async () => {
    const app = await (await upload(png(256, 256))).json();
    expect((await ctx.request(`/api/apps/${appId}/icon`)).status).toBe(401);
    expect((await ctx.request(`/api/apps/${appId}/icon?v=0000000000000000`)).status).toBe(401);

    const stranger = await ctx.user("stranger@other.test");
    expect((await ctx.request(`/api/apps/${appId}/icon`, { token: stranger.token })).status).toBe(
      404,
    );

    const member = await ctx.request(`/api/apps/${appId}/icon`, { token: owner.token });
    expect(member.status).toBe(200);
    expect(member.headers.get("cache-control")).toBe("private, no-cache");
    const revalidated = await ctx.request(`/api/apps/${appId}/icon`, {
      token: owner.token,
      headers: { "if-none-match": `"${app.icon_sha256}"` },
    });
    expect(revalidated.status).toBe(304);
  });

  it("are replaced by new bytes, keep their URL for the same bytes, and record who set them", async () => {
    const first = await (await upload(png(512, 512, 1))).json();
    const same = await (await upload(png(512, 512, 1), { source: "cli" })).json();
    expect(same.changed).toBe(false);
    expect(same.icon_url).toBe(first.icon_url);
    expect(same.icon_source).toBe("cli");

    const second = await (await upload(png(512, 512, 2), { source: "cli" })).json();
    expect(second.changed).toBe(true);
    expect(second.icon_url).not.toBe(first.icon_url);
    expect((await ctx.request(pathOf(first.icon_url))).status).toBe(401);
    expect(await storedIcons()).toBe(1);
  });

  it("refuse SVG, wrong shapes and sizes, oversized bodies and unknown sources", async () => {
    const svg = await upload('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
    expect(svg.status).toBe(400);
    expect((await svg.json()).reason).toBe("icon_svg");
    expect((await (await upload(png(512, 256))).json()).reason).toBe("icon_not_square");
    expect((await (await upload(png(32, 32))).json()).reason).toBe("icon_too_small");
    expect((await (await upload(png(2048, 2048))).json()).reason).toBe("icon_too_big");
    expect((await upload(new Uint8Array(600 * 1024))).status).toBe(413);
    expect((await upload(png(512, 512), { source: "robot" })).status).toBe(400);
    expect(await storedIcons()).toBe(0);
  });

  it("are changed by app admins only", async () => {
    const developer = await ctx.user("dev@acme.test");
    await ctx.request(`/api/apps/${appId}/permissions`, {
      method: "POST",
      token: owner.token,
      json: { email: developer.email, role: "developer" },
    });
    expect((await upload(png(512, 512), { token: developer.token })).status).toBe(403);
    const stranger = await ctx.user("stranger@other.test");
    expect((await upload(png(512, 512), { token: stranger.token })).status).toBe(404);
    expect(
      (
        await ctx.request(`/api/apps/${appId}/icon`, {
          method: "DELETE",
          token: developer.token,
        })
      ).status,
    ).toBe(403);
  });

  it("are removed with DELETE, and give way to an external URL", async () => {
    const uploaded = await (await upload(png(512, 512))).json();
    const removed = await ctx.request(`/api/apps/${appId}/icon`, {
      method: "DELETE",
      token: owner.token,
    });
    expect(removed.status).toBe(204);
    expect(await storedIcons()).toBe(0);
    expect((await ctx.request(pathOf(uploaded.icon_url))).status).toBe(401);
    const cleared = await (await ctx.request(`/api/apps/${appId}`, { token: owner.token })).json();
    expect(cleared.icon_url).toBeUndefined();
    expect(cleared.icon_sha256).toBeNull();

    await upload(png(512, 512));
    const external = await ctx.request(`/api/apps/${appId}`, {
      method: "PUT",
      token: owner.token,
      json: { icon_url: "https://cdn.acme.test/icon.png" },
    });
    const app = await external.json();
    expect(app.icon_url).toBe("https://cdn.acme.test/icon.png");
    expect(app.icon_sha256).toBeNull();
    expect(await storedIcons()).toBe(0);

    const script = await ctx.request(`/api/apps/${appId}`, {
      method: "PUT",
      token: owner.token,
      json: { icon_url: "javascript:alert(1)" },
    });
    expect(script.status).toBe(400);
  });

  it("are deleted with their app", async () => {
    await upload(png(512, 512));
    const deleted = await ctx.request(`/api/apps/${appId}`, {
      method: "DELETE",
      token: owner.token,
    });
    expect(deleted.status).toBe(204);
    expect(await storedIcons()).toBe(0);
  });
});
