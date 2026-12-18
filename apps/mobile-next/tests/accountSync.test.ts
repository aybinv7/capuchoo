import { expect, test } from "vite-plus/test";
import {
  accountSyncState,
  provideAccountSync,
  syncAccount,
} from "../src/shared/sync/accountSync.js";

test("a second request for the same account joins the one running", async () => {
  let calls = 0;
  let finish: () => void = () => undefined;
  provideAccountSync(() => {
    calls += 1;
    return new Promise<void>((resolve) => {
      finish = resolve;
    });
  });

  const first = syncAccount("a");
  const second = syncAccount("a");
  expect(second).toBe(first);
  expect(accountSyncState.value).toMatchObject({ accountId: "a", running: true });
  finish();
  await first;
  expect(calls).toBe(1);
  expect(accountSyncState.value).toMatchObject({ running: false, error: null });
});

test("a failure is reported in the state and to the caller, and the next request runs again", async () => {
  let calls = 0;
  provideAccountSync(async () => {
    calls += 1;
    if (calls === 1) throw new Error("offline");
  });

  await expect(syncAccount("b")).rejects.toThrow("offline");
  expect(accountSyncState.value.error?.message).toBe("offline");
  await syncAccount("b");
  expect(calls).toBe(2);
});
