import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const clearAllCookies = vi.hoisted(() => vi.fn());
vi.mock("@capacitor/core", () => ({ CapacitorCookies: { clearAllCookies } }));

import { clearCookies } from "@/shared/native/cookies";

describe("clearCookies", () => {
  beforeEach(() => {
    clearAllCookies.mockReset();
  });

  it("empties the jar", async () => {
    clearAllCookies.mockResolvedValue(undefined);
    await clearCookies();
    expect(clearAllCookies).toHaveBeenCalledOnce();
  });

  it("never stops what waits for it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    clearAllCookies.mockRejectedValue(new Error("no plugin"));
    await expect(clearCookies()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
