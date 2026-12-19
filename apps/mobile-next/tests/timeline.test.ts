import { describe, expect, test } from "vite-plus/test";
import { dayHeading, groupByDay, newestFirst } from "../src/modules/releases/utils/timeline.js";

const at = (year: number, month: number, day: number, hour = 12) =>
  new Date(year, month - 1, day, hour).toISOString();

describe("release timeline", () => {
  test("natives and bundles interleave by upload time, newest first, stable on ties", () => {
    const items = [
      { id: "apk-old", createdAt: at(2026, 12, 1) },
      { id: "apk-new", createdAt: at(2026, 12, 10) },
      { id: "ota-mid", createdAt: at(2026, 12, 5) },
      { id: "ota-tie", createdAt: at(2026, 12, 10) },
    ];
    expect(newestFirst(items).map((item) => item.id)).toEqual([
      "apk-new",
      "ota-tie",
      "ota-mid",
      "apk-old",
    ]);
  });

  test("groups consecutive items by local day", () => {
    const groups = groupByDay([
      { createdAt: at(2026, 12, 10, 18) },
      { createdAt: at(2026, 12, 10, 9) },
      { createdAt: at(2026, 12, 9, 23) },
    ]);
    expect(groups.map((group) => [group.key, group.items.length])).toEqual([
      ["2026-12-10", 2],
      ["2026-12-09", 1],
    ]);
  });

  test("today and yesterday by name, then a date, with the year only when it differs", () => {
    const now = new Date(2026, 11, 19, 10);
    expect(dayHeading("2026-12-19", now, "en")).toBe("Today");
    expect(dayHeading("2026-12-18", now, "en")).toBe("Yesterday");
    expect(dayHeading("2026-12-10", now, "en")).not.toMatch(/2026/);
    expect(dayHeading("2025-12-10", now, "en")).toMatch(/2025/);
  });
});
