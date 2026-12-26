import { describe, expect, test, vi } from "vite-plus/test";
import { createRunReader } from "../src/modules/releases/utils/runReader.js";
import { ApiError } from "../src/shared/api/errors.js";
import type { ServerBuildDetail } from "../src/shared/api/builds.types.js";

const LIVE = { kind: "pipeline", status: "running", source: "github" } as const;
const signal = () => new AbortController().signal;

function reader(sync: () => Promise<ServerBuildDetail> = async () => detailOf("synced")) {
  let clock = 1_000_000;
  const api = { detail: vi.fn(async () => detailOf("stored")), sync: vi.fn(sync) };
  return {
    api,
    read: createRunReader(api, () => clock),
    pass: (ms: number) => {
      clock += ms;
    },
  };
}

const detailOf = (id: string) => ({ id }) as ServerBuildDetail;

describe("reading a run", () => {
  test("a pipeline under way is read back from its provider, and not at every poll", async () => {
    const { api, read, pass } = reader();
    expect((await read(LIVE, signal())).id).toBe("synced");
    pass(5_000);
    expect((await read(LIVE, signal())).id).toBe("stored");
    pass(10_000);
    expect((await read(LIVE, signal())).id).toBe("synced");
    expect(api.sync).toHaveBeenCalledTimes(2);
  });

  test("nothing else asks the provider", async () => {
    const { api, read } = reader();
    await read(null, signal());
    await read({ ...LIVE, status: "succeeded" }, signal());
    await read({ ...LIVE, kind: "ota" }, signal());
    await read({ ...LIVE, source: "cli" }, signal());
    expect(api.sync).not.toHaveBeenCalled();
    expect(api.detail).toHaveBeenCalledTimes(4);
  });

  test("a refused refresh falls back to what the server holds", async () => {
    const { api, read } = reader(async () => {
      throw new ApiError("Too many requests", 429);
    });
    expect((await read(LIVE, signal())).id).toBe("stored");
    expect(api.detail).toHaveBeenCalledTimes(1);
  });

  test("a page that closed meanwhile asks nothing more", async () => {
    const controller = new AbortController();
    const { api, read } = reader(async () => {
      controller.abort();
      throw new DOMException("Aborted", "AbortError");
    });
    await expect(read(LIVE, controller.signal)).rejects.toThrow("Aborted");
    expect(api.detail).not.toHaveBeenCalled();
  });
});
