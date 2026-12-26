import { describe, expect, it } from "vite-plus/test";
import { furthestChannel, promotedPointers, promotionTargets } from "./promotion-path.js";

const dev = { name: "dev", environment: "dev" as const, kind: "release" as const };
const staging = { name: "staging", environment: "staging" as const, kind: "release" as const };
const prod = { name: "prod", environment: "prod" as const, kind: "release" as const };
const client = { name: "prod-acme", environment: "prod" as const, kind: "client" as const };

describe("promotionTargets", () => {
  it("goes one environment at a time", () => {
    expect(promotionTargets("dev", [prod, staging, dev])).toEqual([staging]);
    expect(promotionTargets("staging", [prod, staging, dev])).toEqual([prod]);
    expect(promotionTargets("prod", [prod, staging, dev])).toEqual([]);
  });

  it("skips an environment the app has no channel for", () => {
    expect(promotionTargets("dev", [dev, prod])).toEqual([prod]);
  });

  it("never names a client channel, which follows its base", () => {
    expect(promotionTargets("staging", [client, staging])).toEqual([]);
  });

  it("names every channel when there is more than one", () => {
    const beta = { ...staging, name: "beta" };
    expect(promotionTargets("dev", [staging, beta, prod])).toEqual([staging, beta]);
  });
});

describe("furthestChannel", () => {
  it("prefers prod, then staging, then dev", () => {
    expect(furthestChannel([dev, prod, staging])).toBe(prod);
    expect(furthestChannel([dev, staging])).toBe(staging);
    expect(furthestChannel([])).toBeNull();
  });
});

describe("promotedPointers", () => {
  const source = { current_bundle_id: "b2", current_native_id: "n2" };

  it("moves what the target does not serve yet", () => {
    expect(promotedPointers(source, { current_bundle_id: "b1", current_native_id: "n2" })).toEqual({
      bundleId: "b2",
      nativeId: null,
    });
  });

  it("can be narrowed to one kind", () => {
    expect(promotedPointers(source, {}, "native")).toEqual({ bundleId: null, nativeId: "n2" });
    expect(promotedPointers(source, {}, "ota")).toEqual({ bundleId: "b2", nativeId: null });
  });

  it("never clears what the target serves", () => {
    expect(promotedPointers({}, source)).toEqual({ bundleId: null, nativeId: null });
  });
});
