import { onlineManager } from "@tanstack/vue-query";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { ApiError } from "../src/shared/api/errors.js";
import { MAX_RETRIES, retryDelay, shouldRetry } from "../src/shared/query/retry.js";

afterEach(() => onlineManager.setOnline(true));

describe("which failures are asked again", () => {
  test("no answer and a server briefly unable to are, up to the limit", () => {
    for (const error of [
      new ApiError("down", 0),
      new ApiError("busy", 503),
      new ApiError("slow down", 429),
      new ApiError("gateway", 502),
    ]) {
      expect(shouldRetry(0, error)).toBe(true);
      expect(shouldRetry(MAX_RETRIES, error)).toBe(false);
    }
  });

  test("a refusal, a deadline already waited out, and a bug are not", () => {
    expect(shouldRetry(0, new ApiError("no", 401))).toBe(false);
    expect(shouldRetry(0, new ApiError("no", 403))).toBe(false);
    expect(shouldRetry(0, new ApiError("gone", 404))).toBe(false);
    expect(shouldRetry(0, new ApiError("unimplemented", 501))).toBe(false);
    expect(shouldRetry(0, new ApiError("late", 0, null, "timeout"))).toBe(false);
    expect(shouldRetry(0, new TypeError("x is undefined"))).toBe(false);
  });

  test("nothing is retried while the phone knows it is offline", () => {
    onlineManager.setOnline(false);
    expect(shouldRetry(0, new ApiError("down", 0))).toBe(false);
  });
});

describe("how long to wait before asking again", () => {
  test("the server's Retry-After wins, capped at thirty seconds", () => {
    expect(retryDelay(0, new ApiError("busy", 503, null, "http", 4_000))).toBe(4_000);
    expect(retryDelay(0, new ApiError("busy", 503, null, "http", 600_000))).toBe(30_000);
  });

  test("otherwise it doubles, with jitter in the upper half", () => {
    const error = new ApiError("down", 0);
    expect(retryDelay(0, error, () => 0)).toBe(500);
    expect(retryDelay(0, error, () => 1)).toBe(1_000);
    expect(retryDelay(2, error, () => 0)).toBe(2_000);
    expect(retryDelay(10, error, () => 1)).toBe(30_000);
  });
});
