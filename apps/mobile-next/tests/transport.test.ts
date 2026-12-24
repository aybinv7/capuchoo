import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { download } from "../src/shared/api/binary.js";
import { ApiError, parseRetryAfter } from "../src/shared/api/errors.js";
import { request, upload } from "../src/shared/api/http.js";
import { send } from "../src/shared/api/transport.js";

const credentials = { endpoint: "https://capuchoo.test", token: "cps_token" };

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

function answer(body: BodyInit | null, init: ResponseInit = {}) {
  const fetch = vi.fn<Fetch>(async () => new Response(body, init));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

function hangUntilAborted() {
  const fetch = vi.fn<Fetch>(
    (_url, init) =>
      new Promise<Response>((_, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a JSON call", () => {
  test("goes to the server's own address with the Bearer token and no cookies", async () => {
    const fetch = answer(JSON.stringify({ id: "x" }), {
      headers: { "content-type": "application/json" },
    });

    await expect(request(credentials, "POST", "/api/things", { a: 1 })).resolves.toEqual({
      id: "x",
    });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://capuchoo.test/api/things");
    expect(init.credentials).toBe("omit");
    expect(init.cache).toBe("no-store");
    expect(init.body).toBe('{"a":1}');
    expect(init.headers).toMatchObject({
      Authorization: "Bearer cps_token",
      "Content-Type": "application/json",
      Accept: "application/json",
    });
  });

  test("sends no body and no content type when there is nothing to send, and an empty answer is null", async () => {
    const fetch = answer(null, { status: 204 });

    await expect(request({ ...credentials, token: null }, "DELETE", "/api/x")).resolves.toBeNull();
    const [, init] = fetch.mock.calls[0]!;
    expect(init.body).toBeUndefined();
    expect(init.headers).not.toHaveProperty("Content-Type");
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  test("a refusal keeps the rest of its body, for a screen that acts on it", async () => {
    answer(JSON.stringify({ error: "Confirm", reason: "confirm_production", confirm: "prod" }), {
      status: 409,
    });
    const error = await request(credentials, "PUT", "/api/x", {}).catch((e: unknown) => e);
    expect(error).toMatchObject({ failure: "conflict", details: { confirm: "prod" } });
  });

  test("a route the server does not know is told apart from a row that is gone", async () => {
    answer("404 Not Found", { status: 404 });
    const route = await request(credentials, "GET", "/api/new").catch((e: unknown) => e);
    answer(JSON.stringify({ error: "App not found", reason: "not_found" }), { status: 404 });
    const row = await request(credentials, "GET", "/api/apps/x").catch((e: unknown) => e);
    expect(route).toMatchObject({ failure: "not_found", unsupported: true });
    expect(row).toMatchObject({ failure: "not_found", unsupported: false });
  });

  test("a refusal carries the server's message, reason, status and Retry-After", async () => {
    answer(JSON.stringify({ error: "Slow down", reason: "rate_limited" }), {
      status: 429,
      headers: { "retry-after": "7" },
    });

    const error = await request(credentials, "GET", "/api/x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 429,
      reason: "rate_limited",
      message: "Slow down",
      kind: "http",
      retryAfterMs: 7_000,
      transient: true,
    });
  });

  test("no answer at all is status 0, offline", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<Fetch>(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    const error = (await request(credentials, "GET", "/api/x").catch(
      (e: unknown) => e,
    )) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(error.kind).toBe("network");
    expect(error.failure).toBe("offline");
    expect(error.message).toContain("capuchoo.test");
  });

  test("no answer in time is a timeout, not offline", async () => {
    hangUntilAborted();

    const error = (await send(
      credentials,
      { method: "GET", path: "/x", timeoutMs: 10 },
      async () => null,
    ).catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.kind).toBe("timeout");
    expect(error.failure).toBe("timeout");
  });

  test("a caller that gives up gets its own abort back, not a server failure", async () => {
    hangUntilAborted();
    const controller = new AbortController();

    const pending = request({ ...credentials, signal: controller.signal }, "GET", "/api/x");
    controller.abort(new DOMException("left the page", "AbortError"));
    const error = await pending.catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(ApiError);
    expect((error as DOMException).name).toBe("AbortError");
  });
});

describe("bytes", () => {
  test("an upload sends the bytes themselves, with their type", async () => {
    const fetch = answer(JSON.stringify({ icon_url: "u" }), {
      headers: { "content-type": "application/json" },
    });
    const bytes = new Uint8Array([1, 2, 3]);

    await upload(credentials, "PUT", "/api/apps/a/icon", bytes, "image/webp");
    const [, init] = fetch.mock.calls[0]!;
    expect(init.body).toBe(bytes);
    expect(init.headers).toMatchObject({ "Content-Type": "image/webp" });
  });

  test("a download returns the bytes and may use the HTTP cache", async () => {
    const fetch = answer(new Uint8Array([9, 8, 7]));

    await expect(download(credentials, "/api/recording-assets/a")).resolves.toEqual(
      new Uint8Array([9, 8, 7]),
    );
    const [, init] = fetch.mock.calls[0]!;
    expect(init.cache).toBe("default");
    expect(init.headers).toMatchObject({ Accept: "*/*", Authorization: "Bearer cps_token" });
  });
});

test("Retry-After reads both of its forms", () => {
  expect(parseRetryAfter("3")).toBe(3_000);
  expect(parseRetryAfter("Wed, 21 Oct 2026 07:28:10 GMT", Date.parse("2026-10-21T07:28:00Z"))).toBe(
    10_000,
  );
  expect(parseRetryAfter("soon")).toBeNull();
  expect(parseRetryAfter(null)).toBeNull();
});
