import { describe, expect, it } from "vite-plus/test";
import { describeMinNativeProblems } from "./min-native.js";

const dev = { name: "dev", environment: "dev" as const };
const facts = { kind: "ota" as const, channel: dev, minNative: 40, sharedFrom: 46 };

describe("describeMinNativeProblems", () => {
  it("refuses a number counted before the shared ones, naming where they start", () => {
    expect(describeMinNativeProblems(facts)).toEqual([expect.stringContaining("Name build 46")]);
  });

  it("has nothing to say otherwise", () => {
    expect(describeMinNativeProblems({ ...facts, minNative: 46 })).toEqual([]);
    expect(describeMinNativeProblems({ ...facts, minNative: undefined })).toEqual([]);
    expect(describeMinNativeProblems({ ...facts, sharedFrom: null })).toEqual([]);
    expect(describeMinNativeProblems({ ...facts, kind: "native" })).toEqual([]);
  });

  it("leaves prod, from which nothing is promoted, to its own numbers", () => {
    const prod = { name: "prod", environment: "prod" as const };
    expect(describeMinNativeProblems({ ...facts, channel: prod })).toEqual([]);
  });
});
