import { describe, expect, it } from "vite-plus/test";
import { appendToLanes, emptyLanes, lastAtOrBefore } from "./lanes";
import { parseSegment } from "./ndjson";

/** `insert into item values (2,'milk ✓',-0.25,null,'n')` then (3000000000,'big',2,null,null), and an update of id 1. */
const INSERT_B64 = btoa(
  String.fromCharCode(
    ...Uint8Array.from(
      "540501000000006974656d0012000100000000b2d05e0003036269670240000000000000000505120001000000000000000203086d696c6b20e29c9302bfd00000000000000503016e"
        .match(/../g)!
        .map((pair) => Number.parseInt(pair, 16)),
    ),
  ),
);

describe("parseSegment", () => {
  it("skips damaged lines and keeps the rest", () => {
    const text = '{"k":"console","t":1,"d":{}}\nnot json\n{"k":"marker","t":2,"d":{}}\n';
    expect(parseSegment(text).map((event) => event.k)).toEqual(["console", "marker"]);
  });
});

describe("appendToLanes", () => {
  it("routes events to their lanes in time order across appends, and decodes changesets", () => {
    const lanes = emptyLanes();
    appendToLanes(
      lanes,
      [
        {
          k: "network",
          t: 30,
          d: { method: "GET", url: "https://a.test/x", status: 500, duration: 12 },
        },
        { k: "console", t: 10, d: { level: "error", text: "boom" } },
        { k: "replay", t: 5, d: { type: 2, timestamp: 5, data: {} } },
        {
          k: "database",
          t: 20,
          d: {
            db: "main",
            kind: "schema",
            tables: [{ name: "item", columns: [{ name: "id", type: "INTEGER", pk: 1 }] }],
          },
        },
        { k: "database", t: 25, d: { db: "main", kind: "changeset", bytes: { $b64: INSERT_B64 } } },
      ],
      "0",
    );
    appendToLanes(lanes, [{ k: "console", t: 15, d: { level: "warn", text: "late" } }], "1");

    expect(lanes.console.map((entry) => entry.text)).toEqual(["boom", "late"]);
    expect(lanes.replay).toHaveLength(1);
    expect(lanes.schemas.main?.item?.[0]?.name).toBe("id");
    expect(lanes.database[0]!.changes.map((change) => change.new[0])).toEqual([3_000_000_000, 2]);
    expect(lastAtOrBefore(lanes.console, 12)).toBe(0);
    expect(lastAtOrBefore(lanes.console, 9)).toBe(-1);
  });

  it("keeps an unreadable changeset as an entry with its error", () => {
    const lanes = emptyLanes();
    appendToLanes(
      lanes,
      [{ k: "database", t: 1, d: { db: "main", kind: "changeset", bytes: { $b64: "VA==" } } }],
      "0",
    );
    expect(lanes.database[0]!.error).toBeTruthy();
  });
});
