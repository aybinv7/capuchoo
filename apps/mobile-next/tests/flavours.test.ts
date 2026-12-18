import { describe, expect, test } from "vite-plus/test";
import { flavourKey, flavoursPresent } from "../src/modules/releases/composables/useFlavours.js";

describe("flavours", () => {
  test("present flavours come in release order, unflavoured last", () => {
    expect(
      flavoursPresent([
        { flavour: "prod" },
        { flavour: null },
        { flavour: "dev" },
        { flavour: "prod" },
      ]),
    ).toEqual(["dev", "prod", "none"]);
    expect(flavoursPresent([])).toEqual([]);
    expect(flavourKey(null)).toBe("none");
  });
});
