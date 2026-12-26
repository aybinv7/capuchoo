import { describe, expect, it } from "vite-plus/test";
import { DELIVERY_FLAGS, asksFirst } from "./channel-flags";

describe("channel switches", () => {
  it("asks first on production only", () => {
    expect(asksFirst({ environment: "prod" })).toBe(true);
    expect(asksFirst({ environment: "staging" })).toBe(false);
    expect(asksFirst({ environment: "dev" })).toBe(false);
  });

  it("says what each switch does to phones, both ways", () => {
    for (const flag of DELIVERY_FLAGS) {
      expect(flag.effect.on).not.toBe("");
      expect(flag.effect.off).not.toBe(flag.effect.on);
    }
    const android = DELIVERY_FLAGS.find((flag) => flag.key === "android_enabled");
    expect(android?.effect.off).toContain("no update at all");
  });
});
