import { describe, expect, test } from "vite-plus/test";
import { adoptionSlices } from "../src/modules/overview/utils/adoption.js";

describe("version adoption", () => {
  test("platforms are summed per version, largest first, and the tail is one slice", () => {
    const slices = adoptionSlices(
      [
        { version: "1.2.0", platform: "android", devices: 40 },
        { version: "1.2.0", platform: "ios", devices: 10 },
        { version: "1.1.0", platform: "android", devices: 30 },
        { version: "1.0.0", platform: "android", devices: 10 },
        { version: "0.9.0", platform: "android", devices: 6 },
        { version: "0.8.0", platform: "android", devices: 4 },
      ],
      3,
    );
    expect(slices.map((slice) => [slice.version, slice.devices])).toEqual([
      ["1.2.0", 50],
      ["1.1.0", 30],
      ["1.0.0", 10],
      [null, 10],
    ]);
    expect(slices.reduce((sum, slice) => sum + slice.share, 0)).toBeCloseTo(1);
  });

  test("no devices is no slices, not a division by zero", () => {
    expect(adoptionSlices([])).toEqual([]);
    expect(adoptionSlices([{ version: "1.0.0", devices: 0 }])).toEqual([]);
  });
});
