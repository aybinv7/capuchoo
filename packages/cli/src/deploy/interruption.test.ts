import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vite-plus/test";
import { InterruptedError, onInterruption } from "./interruption.js";

function fakeProcess() {
  const host = Object.assign(new EventEmitter(), { exit: vi.fn() });
  const settled = () => vi.waitFor(() => expect(host.exit).toHaveBeenCalled());
  return { host, settled };
}

describe("onInterruption", () => {
  it("reports before it exits, with the code of the signal", async () => {
    for (const [signal, code] of [
      ["SIGINT", 130],
      ["SIGTERM", 143],
    ] as const) {
      const { host, settled } = fakeProcess();
      const report = vi.fn(async () => {
        expect(host.exit).not.toHaveBeenCalled();
      });
      onInterruption(report, host);
      host.emit(signal);
      await settled();
      expect(report).toHaveBeenCalledTimes(1);
      expect(host.exit).toHaveBeenCalledWith(code);
    }
  });

  it("exits even when the report fails", async () => {
    const { host, settled } = fakeProcess();
    onInterruption(async () => {
      throw new Error("offline");
    }, host);
    host.emit("SIGINT");
    await settled();
    expect(host.exit).toHaveBeenCalledWith(130);
  });

  it("stops listening after the first signal, so a second one ends the process at once", () => {
    const { host } = fakeProcess();
    onInterruption(() => new Promise(() => {}), host);
    host.emit("SIGINT");
    expect(host.listenerCount("SIGINT") + host.listenerCount("SIGTERM")).toBe(0);
  });

  it("tells the work under way before it reports", async () => {
    const { host, settled } = fakeProcess();
    const { signal } = onInterruption(async () => {
      expect(signal.reason).toBeInstanceOf(InterruptedError);
    }, host);
    expect(signal.aborted).toBe(false);
    host.emit("SIGTERM");
    await settled();
    expect(signal.aborted).toBe(true);
  });

  it("leaves nothing behind once released", () => {
    const { host } = fakeProcess();
    onInterruption(async () => {}, host).release();
    expect(host.listenerCount("SIGINT") + host.listenerCount("SIGTERM")).toBe(0);
  });
});
