import { describe, expect, it } from "vite-plus/test";
import { bundle, catalog, channel, native } from "../../testing/fixtures";
import { channelTargets, previewPromotion, promotedArtefacts, promotionRoute } from "./promotion";

const tested = bundle({ id: "b-d", version_name: "1.4.0", flavour: "dev", min_native_version: 41 });
const build = native({ id: "n-d", version_code: 41, flavour: "dev", shared_code: true });
const old = native({ id: "n-p", version_code: 12 });

const dev = channel({
  id: "ch-dev",
  name: "dev",
  environment: "dev",
  current_bundle_id: "b-d",
  current_native_id: "n-d",
});
const staging = channel({ id: "ch-staging", name: "staging", environment: "staging" });
const prod = channel({ id: "ch-prod", current_native_id: "n-p" });
const client = channel({
  id: "ch-acme",
  name: "prod-acme",
  kind: "client",
  base_channel_id: "ch-prod",
  current_bundle_id: "b-d",
});
const releases = catalog({
  shared_builds_from: 41,
  bundles: [tested],
  natives: [old, build],
  channels: [dev, staging, prod, client],
});

describe("promotionRoute", () => {
  it("goes from the channel that serves the release to the next one", () => {
    const route = promotionRoute(tested, releases.channels);
    expect(route?.source.id).toBe("ch-dev");
    expect(route?.targets.map((target) => target.id)).toEqual(["ch-staging"]);
  });

  it("starts at the channel furthest along", () => {
    const ahead = { ...staging, current_bundle_id: "b-d" };
    const route = promotionRoute(tested, [dev, ahead, prod]);
    expect(route?.source.id).toBe("ch-staging");
    expect(route?.targets.map((target) => target.id)).toEqual(["ch-prod"]);
  });

  it("has nowhere to go from prod, from a client channel or from the shelf", () => {
    expect(promotionRoute(old, releases.channels)).toBeNull();
    expect(promotionRoute(tested, [prod, client])).toBeNull();
    expect(promotionRoute(tested, [staging, prod])).toBeNull();
  });
});

describe("promotedArtefacts", () => {
  it("moves what differs and leaves what the target serves already", () => {
    expect(promotedArtefacts(dev, prod, releases).map((entry) => entry.id)).toEqual(["n-d", "b-d"]);
    const upToDate = { ...prod, current_native_id: "n-d" };
    expect(promotedArtefacts(dev, upToDate, releases).map((entry) => entry.id)).toEqual(["b-d"]);
  });
});

describe("channelTargets", () => {
  const names = (source: typeof dev, over: Partial<typeof releases> = {}) =>
    channelTargets(source, { ...releases, ...over }).map((target) => target.name);

  it("offers the next release channel", () => {
    expect(names(dev)).toEqual(["staging"]);
  });

  it("offers nothing once the next channel serves the same", () => {
    const same = { ...staging, current_bundle_id: "b-d", current_native_id: "n-d" };
    expect(names(dev, { channels: [dev, same, prod] })).toEqual([]);
  });

  it("offers nothing from an empty channel, a client channel or prod", () => {
    expect(names(staging)).toEqual([]);
    expect(names(client)).toEqual([]);
    expect(names(prod)).toEqual([]);
  });

  it("offers nothing to an app that builds per channel", () => {
    expect(names(dev, { shared_builds_from: null })).toEqual([]);
  });
});

describe("previewPromotion", () => {
  it("judges a bundle against the native build that moves with it", () => {
    const together = previewPromotion(prod, [build, tested], releases);
    expect([...together.values()].every((preview) => preview.verdict.ok)).toBe(true);

    const alone = previewPromotion(prod, [tested], releases).get("ota")?.verdict;
    expect(alone).toMatchObject({ ok: false, reason: "native-gate" });
  });

  it("refuses both for an app that builds per channel", () => {
    const separate = { ...releases, shared_builds_from: null };
    const verdicts = [...previewPromotion(prod, [build, tested], separate).values()].map(
      (preview) => preview.verdict,
    );
    expect(verdicts).toHaveLength(2);
    expect(verdicts.every((verdict) => !verdict.ok && verdict.reason === "flavour-mismatch")).toBe(
      true,
    );
  });
});
