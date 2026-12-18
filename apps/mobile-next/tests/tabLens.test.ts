import { describe, expect, test } from "vite-plus/test";
import { clampCenter, lensIntent, nearestIndex } from "../src/shared/utils/navigation/tabLens.js";

describe("nearestIndex", () => {
  const centers = [40, 108, 176, 244, 312];

  test("picks the destination whose centre is closest", () => {
    expect(nearestIndex(centers, 0)).toBe(0);
    expect(nearestIndex(centers, 150)).toBe(2);
    expect(nearestIndex(centers, 400)).toBe(4);
  });

  test("a finger exactly between two goes to the first", () => {
    expect(nearestIndex(centers, 74)).toBe(0);
  });

  test("no destinations gives -1", () => {
    expect(nearestIndex([], 10)).toBe(-1);
  });
});

describe("clampCenter", () => {
  test("keeps the pill inside the bar with its margin", () => {
    expect(clampCenter(10, 120, 400, 8)).toBe(68);
    expect(clampCenter(395, 120, 400, 8)).toBe(332);
    expect(clampCenter(200, 120, 400, 8)).toBe(200);
  });

  test("a pill wider than the bar is centred", () => {
    expect(clampCenter(10, 500, 400, 8)).toBe(200);
  });
});

describe("lensIntent", () => {
  test("a sideways slide lifts the pill at once", () => {
    expect(lensIntent(12, 3)).toBe("lift");
    expect(lensIntent(-12, 3)).toBe("lift");
  });

  test("a mostly vertical move gives the gesture up", () => {
    expect(lensIntent(4, -24)).toBe("abandon");
  });

  test("a small wobble keeps waiting for the hold", () => {
    expect(lensIntent(3, 5)).toBe("wait");
  });
});
