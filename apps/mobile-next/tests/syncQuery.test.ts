import { effectScope, nextTick } from "vue";
import { afterEach, expect, test } from "vite-plus/test";
import { queryClient } from "../src/shared/query/queryClient.js";
import { createSyncQuery } from "../src/shared/sync/syncQuery.js";

afterEach(() => queryClient.clear());

test("a second run for the same arguments joins the one under way", async () => {
  const sync = createSyncQuery<[string]>("join", 30_000);
  let calls = 0;
  let finish: () => void = () => undefined;
  sync.provide(() => {
    calls += 1;
    return new Promise<void>((resolve) => {
      finish = resolve;
    });
  });

  const first = sync.run("a");
  const second = sync.run("a");
  await nextTick();
  finish();
  await Promise.all([first, second]);
  expect(calls).toBe(1);
});

test("the handler gets the arguments back out of the key, and a signal", async () => {
  const sync = createSyncQuery<[accountId: string, appId: string]>("args", 30_000);
  const seen: unknown[] = [];
  sync.provide(async (args, signal) => {
    seen.push(args, signal instanceof AbortSignal);
  });

  await sync.run("account", "app");
  expect(seen).toEqual([["account", "app"], true]);
});

test("a failure reaches the caller, is not retried when it is a bug, and the next run runs", async () => {
  const sync = createSyncQuery<[string]>("fail", 30_000);
  let calls = 0;
  sync.provide(async () => {
    calls += 1;
    if (calls === 1) throw new Error("broken");
  });

  await expect(sync.run("b")).rejects.toThrow("broken");
  expect(calls).toBe(1);
  await sync.run("b");
  expect(calls).toBe(2);
});

test("running lists the arguments of every run under way, and nothing once they end", async () => {
  const sync = createSyncQuery<[string]>("running", 30_000);
  let finish: () => void = () => undefined;
  sync.provide(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );

  const scope = effectScope();
  const running = scope.run(() => sync.useRunning())!;
  const run = sync.run("c");
  await nextTick();
  expect(running.value).toEqual([["c"]]);
  finish();
  await run;
  expect(running.value).toEqual([]);
  scope.stop();
});
