import type { StepTarget } from "@capuchoo/core";
import type { NetworkLaneEntry, ResolvedFrame } from "@capuchoo/replay";
import { describe, expect, test } from "vite-plus/test";
import { centredOffset } from "../src/modules/sessions/composables/useRailFollow.js";
import { windowAround } from "../src/modules/sessions/composables/useRailWindow.js";
import { timelineMarks } from "../src/modules/sessions/utils/timelineMarks.js";
import {
  bestLocator,
  curlCommand,
  sessionLink,
  stackText,
} from "../src/modules/sessions/utils/activityText.js";

const target = (overrides: Partial<StepTarget> = {}): StepTarget => ({
  tag: "button",
  role: "button",
  name: "Save",
  text: "Save",
  testId: null,
  id: null,
  css: "main > form > button:nth-of-type(2)",
  unique: { testId: false, id: false, text: true },
  inputType: null,
  ...overrides,
});

const request: NetworkLaneEntry = {
  id: "n1",
  t: 0,
  transport: "fetch",
  method: "POST",
  url: "https://api.test/orders?x=1",
  status: 500,
  duration: 120,
  error: null,
  traceId: null,
  requestHeaders: { "content-type": "application/json" },
  responseHeaders: {},
  requestBody: `{"note":"it's"}`,
  responseBody: null,
  responseSize: null,
};

describe("step rail", () => {
  test("centres a row, and clamps at both ends of the rail", () => {
    const rail = { height: 200, scrollHeight: 1000 };
    expect(centredOffset({ top: 500, height: 40 }, rail)).toBe(420);
    expect(centredOffset({ top: 20, height: 40 }, rail)).toBe(0);
    expect(centredOffset({ top: 990, height: 40 }, rail)).toBe(800);
  });
});

describe("what a detail sheet copies", () => {
  test("prefers a unique test id, then a unique id, then the recorded path", () => {
    expect(
      bestLocator(
        target({
          testId: { attribute: "data-testid", value: 'save "draft"' },
          unique: { testId: true, id: false, text: true },
        }),
      ),
    ).toBe('[data-testid="save \\"draft\\""]');
    expect(
      bestLocator(target({ id: "save", unique: { testId: false, id: true, text: true } })),
    ).toBe("#save");
    expect(bestLocator(target({ testId: { attribute: "data-testid", value: "dup" } }))).toBe(
      "main > form > button:nth-of-type(2)",
    );
  });

  test("writes a request as a cURL command a shell runs as recorded", () => {
    expect(curlCommand(request)).toBe(
      [
        "curl -X POST 'https://api.test/orders?x=1'",
        "-H 'content-type: application/json'",
        `--data-raw '{"note":"it'\\''s"}'`,
      ].join(" \\\n  "),
    );
  });

  test("puts mapped frames in source and keeps the rest as recorded", () => {
    const frames: ResolvedFrame[] = [
      {
        raw: "",
        fn: "e",
        url: "https://localhost/assets/index.js",
        line: 1,
        column: 11,
        library: false,
        original: { source: "src/orders.ts", line: 42, column: 7, name: "submit", context: null },
      },
      {
        raw: "",
        fn: "r",
        url: "https://localhost/assets/vendor.js",
        line: 3,
        column: 4,
        library: false,
        original: null,
      },
      { raw: "", fn: null, url: null, line: null, column: null, library: true, original: null },
    ];
    expect(stackText("TypeError: boom", frames)).toBe(
      [
        "TypeError: boom",
        "    at submit (src/orders.ts:42:7)",
        "    at r (https://localhost/assets/vendor.js:3:4)",
        "    at native",
      ].join("\n"),
    );
  });
});

describe("what a session shares", () => {
  test("links the dashboard's own player, at the moment when there is one", () => {
    expect(sessionLink("https://capuchoo.test/", "app 1", "rec-9")).toBe(
      "https://capuchoo.test/apps/app%201/recordings/rec-9",
    );
    expect(sessionLink("https://capuchoo.test", "a", "r", 12_345.6)).toBe(
      "https://capuchoo.test/apps/a/recordings/r?t=12346",
    );
    expect(sessionLink("https://capuchoo.test", "a", "r", 0)).toBe(
      "https://capuchoo.test/apps/a/recordings/r",
    );
  });
});

describe("the rail's window and the timeline's marks", () => {
  test("draws a window around the anchor, clamped to the list", () => {
    expect(windowAround(0, 10, 3)).toEqual({ start: 0, end: 4 });
    expect(windowAround(50, 100, 3)).toEqual({ start: 47, end: 54 });
    expect(windowAround(99, 100, 3)).toEqual({ start: 96, end: 100 });
    expect(windowAround(0, 0, 3)).toEqual({ start: 0, end: 0 });
  });

  test("merges nearby marks and keeps the worst", () => {
    const marks = timelineMarks(
      [
        { at: 0, kind: "step" },
        { at: 1000, kind: "warning" },
        { at: 1001, kind: "error" },
        { at: 5000, kind: "warning" },
        { at: 9000, kind: "request" },
      ],
      10_000,
      100,
    );
    expect(marks).toEqual([
      { ratio: 0.1, tone: "error" },
      { ratio: 0.5, tone: "warning" },
      { ratio: 0.9, tone: "error" },
    ]);
    expect(timelineMarks([{ at: 1, kind: "error" }], 0)).toEqual([]);
  });
});
