import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { ApiError } from "../src/shared/api/errors.js";
import type { ServerEventPage } from "../src/shared/api/events.js";
import { followEvents } from "../src/shared/live/followEvents.js";
import { coalesce } from "../src/shared/utils/async/coalesce.js";

const page = (cursor: string, types: string[] = [], reset = false): ServerEventPage => ({
  cursor,
  reset,
  events: types.map((type) => ({ type, data: {} })),
});

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("followEvents", () => {
  function follow(answers: (ServerEventPage | Error)[], start: string | null = null) {
    const controller = new AbortController();
    const asked: [string | null, number][] = [];
    const heard: string[] = [];
    const cursor = { value: start };
    const ended = followEvents({
      cursor,
      signal: controller.signal,
      poll: (after, wait) => {
        asked.push([after, wait]);
        const answer = answers.shift();
        if (!answer) return new Promise(() => undefined);
        return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
      },
      onReset: () => void heard.push("reset"),
      onEvents: (events) => void heard.push(...events.map((event) => event.type)),
    });
    return { asked, heard, cursor, ended, stop: () => controller.abort() };
  }

  test("begins with a reset, then waits for what comes after its cursor", async () => {
    const feed = follow([page("5"), page("6", ["build"])]);
    await vi.advanceTimersByTimeAsync(0);
    expect(feed.asked.slice(0, 2)).toEqual([
      [null, 0],
      ["5", 25],
    ]);
    expect(feed.heard).toEqual(["reset", "build"]);
    expect(feed.cursor.value).toBe("6");
    feed.stop();
  });

  test("resumed from a cursor, only what happened since is heard, and is asked for at once", async () => {
    const feed = follow([page("9", ["channel"])], "7");
    await vi.advanceTimersByTimeAsync(0);
    expect(feed.asked[0]).toEqual(["7", 0]);
    expect(feed.heard).toEqual(["channel"]);
    feed.stop();
  });

  test("rounds are a second apart, however fast the server answers", async () => {
    const feed = follow([page("2", ["build"]), page("3", ["build"]), page("4")], "1");
    await vi.advanceTimersByTimeAsync(900);
    expect(feed.asked).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(feed.asked).toHaveLength(2);
    feed.stop();
  });

  test("missed events and a restarted server both mean everything may have moved", async () => {
    const feed = follow([page("8", ["build"], true), page("2")], "7");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(feed.heard).toEqual(["reset", "reset"]);
    expect(feed.cursor.value).toBe("2");
    feed.stop();
  });

  test("a lost connection is asked again without waiting; a refusal ends the feed", async () => {
    const feed = follow(
      [new ApiError("gone", 0), page("8", ["build"]), new ApiError("no", 403)],
      "7",
    );
    const ended = expect(feed.ended).rejects.toMatchObject({ status: 403 });
    await vi.advanceTimersByTimeAsync(5_000);
    await ended;
    expect(feed.asked).toEqual([
      ["7", 0],
      ["7", 0],
      ["8", 25],
    ]);
    expect(feed.heard).toEqual(["build"]);
  });

  test("stopping ends it quietly", async () => {
    const feed = follow([page("2")], "1");
    await vi.advanceTimersByTimeAsync(10);
    feed.stop();
    await expect(feed.ended).resolves.toBeUndefined();
  });
});

describe("coalesce", () => {
  test("a burst becomes one run now and one after it, never none", async () => {
    const controller = new AbortController();
    let runs = 0;
    const request = coalesce(
      async () => {
        runs += 1;
        await new Promise((resolve) => setTimeout(resolve, 500));
      },
      1_000,
      controller.signal,
      () => undefined,
    );
    request();
    request();
    request();
    expect(runs).toBe(1);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(runs).toBe(2);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(runs).toBe(2);
    request();
    expect(runs).toBe(3);
    controller.abort();
  });

  test("a failed run is reported and the next one still runs", async () => {
    const controller = new AbortController();
    const errors: unknown[] = [];
    let runs = 0;
    const request = coalesce(
      async () => {
        runs += 1;
        if (runs === 1) throw new Error("broken");
      },
      100,
      controller.signal,
      (error) => errors.push(error),
    );
    request();
    await vi.advanceTimersByTimeAsync(200);
    request();
    expect(runs).toBe(2);
    expect(errors).toHaveLength(1);
    controller.abort();
  });
});
