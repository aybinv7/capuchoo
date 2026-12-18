import { appendToLanes, emptyLanes } from "@capuchoo/replay";
import { describe, expect, it } from "vite-plus/test";
import { buildActivity } from "./activity";
import { stateAt } from "./db-state";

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

describe("buildActivity", () => {
  it("lists appended lane entries in time order with their tone", () => {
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

    const activity = buildActivity(lanes);
    expect(activity.map((item) => [item.lane, item.tone])).toEqual([
      ["console", "danger"],
      ["console", "warning"],
      ["database", "success"],
      ["network", "danger"],
    ]);
  });
});

describe("stateAt", () => {
  it("replays changesets up to the playhead", () => {
    const lanes = emptyLanes();
    appendToLanes(
      lanes,
      [{ k: "database", t: 10, d: { db: "main", kind: "changeset", bytes: { $b64: INSERT_B64 } } }],
      "0",
    );
    expect(stateAt(lanes.database, 5, "main").size).toBe(0);
    const rows = stateAt(lanes.database, 10, "main").get("item")!;
    expect([...rows.keys()].sort()).toEqual(["2", "3000000000"]);
    expect(rows.get("2")!.values).toEqual([2, "milk ✓", -0.25, null, "n"]);
  });
});
