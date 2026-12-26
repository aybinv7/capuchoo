import { expect, test } from "vite-plus/test";
import {
  isRefined,
  refineFromQuery,
  toDeviceFilter,
} from "../src/modules/devices/utils/deviceRefine.js";

const NOW = Date.parse("2026-12-26T10:00:00.000Z");

test("another screen opens the list already narrowed", () => {
  expect(refineFromQuery({ active: "1" })).toEqual({
    activeDays: 1,
    channelId: null,
    version: null,
  });
  expect(refineFromQuery({ version: "1.2.0", channel: "c1" })).toEqual({
    activeDays: null,
    channelId: "c1",
    version: "1.2.0",
  });
});

test("a filter that makes no sense narrows nothing", () => {
  for (const active of ["0", "-1", "1.5", "soon", "9999", undefined])
    expect(isRefined(refineFromQuery({ active }))).toBe(false);
});

test("the last day is counted back from now", () => {
  const refine = refineFromQuery({ active: "1" });
  expect(toDeviceFilter(refine, NOW).activeSince).toBe("2026-12-25T10:00:00.000Z");
  expect(toDeviceFilter(refineFromQuery({}), NOW).activeSince).toBeNull();
});
