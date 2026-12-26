import { describe, expect, it } from "vite-plus/test";
import { bundle, channel, native } from "../../testing/fixtures";
import { deliveryNotices, type NoticeFacts } from "./notices";
import { deliveredText, rolledBackText } from "./outcome";

const current = native({ id: "n-5", version_name: "1.2.2", version_code: 5 });
const lower = native({ id: "n-4", version_name: "1.1.1", version_code: 4 });
const phones = [
  { platform: "android", version_code: 5, devices: 4 },
  { platform: "android", version_code: 3, devices: 2 },
  { platform: "android", version_code: 1, devices: 1 },
  { platform: "ios", version_code: 1, devices: 9 },
];

const facts = (overrides: Partial<NoticeFacts> = {}): NoticeFacts => ({
  channel: channel({ current_native_id: "n-5" }),
  artefacts: [bundle({ version_name: "1.2.4", min_native_version: 5 })],
  currentNative: current,
  phones,
  ...overrides,
});
const ids = (overrides: Partial<NoticeFacts>) =>
  deliveryNotices(facts(overrides)).map((notice) => notice.id);

describe("deliveryNotices", () => {
  it("has nothing to say about an ordinary move, or about no move", () => {
    expect(ids({})).toEqual([]);
    expect(ids({ artefacts: [], channel: channel({ paused: true }) })).toEqual([]);
  });

  it("says that a paused channel reaches nobody", () => {
    expect(ids({ channel: channel({ paused: true }) })).toEqual(["paused"]);
  });

  it("counts the phones a native rollback does not bring back", () => {
    const [notice] = deliveryNotices(facts({ artefacts: [lower], rollback: true }));
    expect(notice?.id).toBe("native-rollback");
    expect(notice?.text).toContain("4 phones already run a newer build and keep it");
    expect(notice?.text).toContain("1.1.1 (4)");
  });

  it("still says it when an older server sends no phones", () => {
    const [notice] = deliveryNotices(facts({ artefacts: [lower], rollback: true, phones: [] }));
    expect(notice?.text).toContain("A phone that already runs a newer build keeps it");
  });

  it("warns when phones with an older app take a bundle without a minimum build", () => {
    const [notice] = deliveryNotices(facts({ artefacts: [bundle({ version_name: "1.2.4" })] }));
    expect(notice?.id).toBe("older-builds");
    expect(notice?.text).toContain("3 phones on prod run an older app than 1.2.2 (5)");
    expect(notice?.text).toContain("--min-native 5");
  });

  it("judges the bundle against the native build that moves with it", () => {
    const next = native({ id: "n-6", version_name: "1.3.0", version_code: 6 });
    const [notice] = deliveryNotices(facts({ artefacts: [next, bundle()] }));
    expect(notice?.text).toContain("7 phones on prod run an older app than 1.3.0 (6)");
  });

  it("stays quiet about older builds when every phone is up to date", () => {
    expect(ids({ artefacts: [bundle()], phones: [phones[0]!] })).toEqual([]);
    expect(ids({ artefacts: [bundle()], currentNative: null })).toEqual([]);
  });

  it("points out a test name on its way to production only", () => {
    const named = [bundle({ version_name: "1.5.0-dev.3", min_native_version: 5 })];
    expect(ids({ artefacts: named })).toEqual(["test-name"]);
    expect(ids({ artefacts: named, channel: channel({ environment: "staging" }) })).toEqual([]);
  });
});

describe("the message after a move", () => {
  it("says live only when phones can get it", () => {
    const moved = [current, bundle({ version_name: "1.2.4" })];
    expect(deliveredText(moved, { name: "prod", paused: false })).toBe(
      "1.2.2 (5) and 1.2.4 are live on prod",
    );
    expect(deliveredText(moved, { name: "prod", paused: true })).toContain("It is paused");
    expect(rolledBackText(lower, { name: "prod", paused: true })).toContain("It is paused");
  });
});
