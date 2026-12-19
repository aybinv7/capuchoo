import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createTestContext, type TestContext } from "./harness";

let ctx: TestContext;
beforeEach(async () => {
  ctx = await createTestContext();
});
afterEach(async () => {
  await ctx.close();
});

const preflight = (path: string) =>
  ctx.request(path, {
    method: "OPTIONS",
    headers: {
      origin: "https://localhost",
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type",
    },
  });

describe("CORS", () => {
  it("lets an app's WebView call the device endpoints", async () => {
    for (const path of [
      "/api/update",
      "/api/stats",
      "/api/native-updates/log",
      "/api/channel_self",
      "/api/device_attributes",
    ]) {
      const response = await preflight(path);
      expect(response.status, path).toBeLessThan(300);
      expect(response.headers.get("access-control-allow-origin"), path).toBe("*");
      expect(response.headers.get("access-control-allow-credentials"), path).toBeNull();
    }
    const check = await ctx.request("/api/update", {
      method: "POST",
      headers: { origin: "https://localhost" },
      json: { app_id: "com.none", device_id: "d", platform: "android" },
    });
    expect(check.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("opens the management API to the phone's fetch, Bearer only, never with credentials", async () => {
    for (const path of ["/api/auth/login", "/api/apps", "/api/api-keys", "/api/channels/x/point"]) {
      const response = await ctx.request(path, {
        method: "OPTIONS",
        headers: {
          origin: "https://localhost",
          "access-control-request-method": "POST",
          "access-control-request-headers": "authorization,content-type",
        },
      });
      expect(response.status).toBeLessThan(300);
      expect(response.headers.get("access-control-allow-origin")).toBe("*");
      expect(response.headers.get("access-control-allow-headers")).toMatch(/authorization/i);
      expect(response.headers.get("access-control-allow-credentials")).toBeNull();
    }
    const refused = await ctx.request("/api/auth/me", { headers: { origin: "https://localhost" } });
    expect(refused.status).toBe(401);
    expect(refused.headers.get("access-control-allow-origin")).toBe("*");
    expect(refused.headers.get("access-control-expose-headers")).toMatch(/retry-after/i);
  });

  it("still refuses a cookie session's write from another origin", async () => {
    const response = await ctx.request("/api/auth/logout", {
      method: "POST",
      headers: { origin: "https://evil.example", cookie: "capuchoo_session=cps_unknown" },
    });
    expect(response.status).toBe(403);
    expect(((await response.json()) as { reason: string }).reason).toBe("csrf");
  });
});
