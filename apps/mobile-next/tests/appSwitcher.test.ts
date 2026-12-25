import { describe, expect, test } from "vite-plus/test";
import { filterApps } from "../src/shell/utils/filterApps.js";
import { shouldDismiss } from "../src/shell/utils/sheetDrag.js";

const apps = [
  { name: "Presalio", bundle_id: "com.acme.presalio" },
  { name: "Store", bundle_id: "com.acme.store" },
  { name: "Élan", bundle_id: "com.other.elan" },
];

describe("filterApps", () => {
  test("matches a name or a bundle id, whatever the case", () => {
    expect(filterApps(apps, " PRES ").map((app) => app.name)).toEqual(["Presalio"]);
    expect(filterApps(apps, "acme").map((app) => app.name)).toEqual(["Presalio", "Store"]);
    expect(filterApps(apps, "élan")).toHaveLength(1);
    expect(filterApps(apps, "zzz")).toEqual([]);
  });

  test("a blank term keeps the very same list, so nothing renders again", () => {
    expect(filterApps(apps, "  ")).toBe(apps);
  });
});

describe("shouldDismiss", () => {
  const height = 600;

  test("a quarter of the way closes, less settles back", () => {
    expect(shouldDismiss({ travel: 150, height, velocity: 0 })).toBe(true);
    expect(shouldDismiss({ travel: 149, height, velocity: 0 })).toBe(false);
  });

  test("a flick closes however short, unless it is only a tap that moved", () => {
    expect(shouldDismiss({ travel: 30, height, velocity: 0.8 })).toBe(true);
    expect(shouldDismiss({ travel: 6, height, velocity: 2 })).toBe(false);
  });

  test("a finger on its way back keeps the sheet", () => {
    expect(shouldDismiss({ travel: 400, height, velocity: -0.8 })).toBe(false);
  });
});
