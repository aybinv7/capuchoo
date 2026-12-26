import { readFileSync } from "node:fs";
import { describe, expect, test } from "vite-plus/test";
import type {
  Bundle,
  Channel,
  NativeBuild,
  ServedChannel,
} from "../src/domains/catalog/catalog.repository.js";
import { artefactLabel, type Artefact } from "../src/modules/releases/utils/artefact.js";
import { pointBlock, type PointQuestion } from "../src/modules/releases/utils/pointRule.js";
import {
  buildPromotionRoutes,
  promotionBlocks,
  promotionMoves,
  promotionRoutes,
} from "../src/modules/releases/utils/promotion.js";
import { reachNotes } from "../src/modules/releases/utils/reach.js";

const AT = "2026-12-26T10:00:00.000Z";
const SHARED_FROM = 100;

function native(code: number, over: Partial<NativeBuild> = {}): NativeBuild {
  return {
    account_id: "a",
    id: `n${code}`,
    app_id: "app",
    version_name: `1.${code}.0`,
    version_code: code,
    flavour: "dev",
    size_bytes: 1,
    sha256: null,
    signed: 1,
    signing_cert_sha256: "cert",
    required: 0,
    release_notes: null,
    min_sdk: 24,
    uploaded_by: null,
    channels: "[]",
    created_at: AT,
    ...over,
  };
}

function bundle(version: string, over: Partial<Bundle> = {}): Bundle {
  return {
    account_id: "a",
    id: `b${version}`,
    app_id: "app",
    version_name: version,
    flavour: "dev",
    size_bytes: 1,
    sha256: null,
    signed: 1,
    min_native_version: null,
    required: 0,
    release_notes: null,
    uploaded_by: null,
    channels: "[]",
    created_at: AT,
    ...over,
  };
}

function serving(
  name: string,
  environment: Channel["environment"],
  builds: { native?: NativeBuild; bundle?: Bundle } = {},
  over: Partial<Channel> = {},
): ServedChannel {
  return {
    channel: {
      account_id: "a",
      id: `c-${name}`,
      app_id: "app",
      name,
      environment,
      kind: "release",
      base_channel_id: null,
      android_enabled: 1,
      paused: 0,
      current_native_id: builds.native?.id ?? null,
      current_bundle_id: builds.bundle?.id ?? null,
      updated_at: AT,
      devices: 0,
      active_24h: 0,
      on_current: 0,
      installs_24h: 0,
      failures_24h: 0,
      ...over,
    },
    native: builds.native ?? null,
    bundle: builds.bundle ?? null,
  };
}

const nativeOf = (row: NativeBuild): Artefact => ({ kind: "native", row });
const bundleOf = (row: Bundle): Artefact => ({ kind: "bundle", row });
const ask = (question: Partial<PointQuestion> & Pick<PointQuestion, "served" | "artefact">) =>
  pointBlock({ sharedBuildsFrom: SHARED_FROM, ...question });

describe("which build a channel may serve", () => {
  const prodNative = native(101, { flavour: "prod" });
  const prod = serving("prod", "prod", { native: prodNative });

  test("without shared builds, another flavour is refused and nothing else is judged", () => {
    const alone = { served: prod, sharedBuildsFrom: null };
    expect(pointBlock({ ...alone, artefact: nativeOf(native(120)) })).toBe("flavour");
    expect(pointBlock({ ...alone, artefact: nativeOf(prodNative) })).toBe("current");
    const older = native(50, { flavour: "prod" });
    expect(pointBlock({ ...alone, artefact: nativeOf(older) })).toBeNull();
    const unflavoured = native(120, { flavour: null });
    expect(pointBlock({ ...alone, artefact: nativeOf(unflavoured) })).toBeNull();
  });

  test("with shared builds, a build of another flavour counted for all of them is accepted", () => {
    expect(ask({ served: prod, artefact: nativeOf(native(120)) })).toBeNull();
    expect(ask({ served: prod, artefact: bundleOf(bundle("2.0.0")) })).toBeNull();
  });

  test.each<[string, Artefact, ServedChannel, string]>([
    ["a number from before", nativeOf(native(99)), prod, "oldNumber"],
    [
      "another certificate",
      nativeOf(native(120, { signing_cert_sha256: "other" })),
      prod,
      "signer",
    ],
    [
      "no known certificate",
      nativeOf(native(120, { signing_cert_sha256: null })),
      prod,
      "signerUnknown",
    ],
    ["no flavour", nativeOf(native(120, { flavour: null })), prod, "unflavoured"],
    ["a lower number", nativeOf(native(100)), prod, "older"],
    ["an old gate", bundleOf(bundle("2.0.0", { min_native_version: 40 })), prod, "oldGate"],
    ["a gate it cannot meet", bundleOf(bundle("2.0.0", { min_native_version: 110 })), prod, "gate"],
    [
      "a channel without Android",
      nativeOf(native(120)),
      serving("prod", "prod", {}, { android_enabled: 0 }),
      "platform",
    ],
  ])("%s is refused", (_, artefact, served, block) => {
    expect(ask({ served, artefact })).toBe(block);
  });

  test("a rollback goes to an older build of any flavour the channel has served", () => {
    const served = serving("prod", "prod", { native: native(120) });
    expect(ask({ served, artefact: nativeOf(native(110)), rollback: true })).toBeNull();
    expect(ask({ served, artefact: nativeOf(native(130)), rollback: true })).toBe("notLower");
  });

  test("a refusal resting on a build this phone does not have is left to the server", () => {
    const unknown = serving("prod", "prod", {}, { current_native_id: "ios" });
    const gated = bundleOf(bundle("2.0.0", { min_native_version: 110 }));
    expect(ask({ served: unknown, artefact: gated })).toBeNull();
    expect(ask({ served: unknown, artefact: nativeOf(native(110)), rollback: true })).toBeNull();
    expect(ask({ served: serving("prod", "prod"), artefact: gated })).toBe("gate");
  });
});

describe("where a release goes next", () => {
  const build = native(120);
  const patch = bundle("2.0.0", { min_native_version: 120 });
  const dev = serving("dev", "dev", { native: build, bundle: patch });
  const staging = serving("staging", "staging");
  const prod = serving("prod", "prod");
  const targets = (routes: ReturnType<typeof promotionRoutes>) =>
    routes.map(({ target }) => target.channel.name);

  test("from dev to staging, from staging to prod, from prod nowhere", () => {
    const all = [prod, staging, dev];
    expect(targets(promotionRoutes(dev, all, SHARED_FROM))).toEqual(["staging"]);
    const tested = serving("staging", "staging", { native: build });
    expect(targets(promotionRoutes(tested, all, SHARED_FROM))).toEqual(["prod"]);
    expect(promotionRoutes(serving("prod", "prod", { native: build }), all, SHARED_FROM)).toEqual(
      [],
    );
  });

  test("an app without staging goes from dev to prod, to each prod channel it has", () => {
    const beta = serving("beta", "prod");
    expect(targets(promotionRoutes(dev, [dev, prod, beta], SHARED_FROM))).toEqual(["prod", "beta"]);
  });

  test("an app that did not turn it on, or a server too old to say, offers nothing", () => {
    expect(promotionRoutes(dev, [dev, staging, prod], null)).toEqual([]);
    expect(buildPromotionRoutes(build.id, [dev, staging, prod], null)).toEqual([]);
  });

  test("nothing is offered when the next channel serves the same, or the source serves nothing", () => {
    const same = serving("staging", "staging", { native: build, bundle: patch });
    expect(promotionRoutes(dev, [dev, same, prod], SHARED_FROM)).toEqual([]);
    expect(promotionRoutes(serving("dev", "dev"), [dev, staging], SHARED_FROM)).toEqual([]);
  });

  test("a client's channel neither gives nor takes a promotion", () => {
    const client = serving("acme", "staging", {}, { kind: "client" });
    expect(targets(promotionRoutes(dev, [dev, client, prod], SHARED_FROM))).toEqual(["prod"]);
    const source = serving("acme", "dev", { native: build }, { kind: "client" });
    expect(promotionRoutes(source, [source, prod], SHARED_FROM)).toEqual([]);
  });

  test("a build moves on from the channel furthest along that serves it", () => {
    const tested = serving("staging", "staging", { native: build });
    const [route] = buildPromotionRoutes(build.id, [dev, tested, prod], SHARED_FROM);
    expect(route?.source.channel.name).toBe("staging");
    expect(route?.target.channel.name).toBe("prod");
    expect(buildPromotionRoutes("n1", [dev, tested, prod], SHARED_FROM)).toEqual([]);
  });

  test("only what the target does not serve moves, with what it replaces", () => {
    const old = bundle("1.9.0", { flavour: "staging" });
    const target = serving("staging", "staging", { native: build, bundle: old });
    const moves = promotionMoves({ source: dev, target });
    expect(moves).toEqual([{ artefact: bundleOf(patch), from: bundleOf(old) }]);
    expect(promotionMoves({ source: dev, target: staging }).map((move) => move.from)).toEqual([
      null,
      null,
    ]);
  });

  test("a bundle is judged against the native build that moves with it", () => {
    const both = [bundleOf(patch), nativeOf(build)];
    expect(promotionBlocks(staging, both, SHARED_FROM).size).toBe(0);
    expect([...promotionBlocks(staging, [bundleOf(patch)], SHARED_FROM)]).toEqual([
      ["bundle", "gate"],
    ]);
  });

  test("a native build that is refused can be left behind and the bundle still goes", () => {
    const free = bundle("2.0.0");
    const signed = serving("prod", "prod", {
      native: native(110, { signing_cert_sha256: "store" }),
    });
    const all = [nativeOf(build), bundleOf(free)];
    expect([...promotionBlocks(signed, all, SHARED_FROM)]).toEqual([["native", "signer"]]);
    expect(promotionBlocks(signed, [bundleOf(free)], SHARED_FROM).size).toBe(0);
  });
});

describe("what a move says it does", () => {
  const channel = (environment: "dev" | "prod", paused = 0) => ({ environment, paused });

  test("delivering and rolling back a bundle reach phones on their next check", () => {
    expect(reachNotes({ channel: channel("dev"), kind: "native" })).toEqual([
      "delivery.deliver.text",
    ]);
    expect(reachNotes({ channel: channel("prod"), kind: "bundle", rollback: true })).toEqual([
      "delivery.deliver.textProd",
    ]);
  });

  test("rolling a native build back leaves the phones that have the newer one", () => {
    expect(reachNotes({ channel: channel("dev"), kind: "native", rollback: true })).toEqual([
      "delivery.reach.nativeRollback",
    ]);
  });

  test("a paused channel reaches nobody, whatever the move", () => {
    expect(reachNotes({ channel: channel("dev", 1), kind: "bundle" })).toEqual([
      "delivery.reach.paused",
    ]);
    expect(reachNotes({ channel: channel("prod", 1), kind: "native", rollback: true })).toEqual([
      "delivery.reach.production",
      "delivery.reach.paused",
      "delivery.reach.nativeRollback",
    ]);
  });
});

test("a native build is named with its number, a bundle by its version", () => {
  expect(artefactLabel(nativeOf(native(120)))).toBe("1.120.0 (120)");
  expect(artefactLabel(bundleOf(bundle("2.0.0")))).toBe("2.0.0");
});

test("every refusal is explained, in full and in the list of channels", () => {
  const { delivery } = JSON.parse(
    readFileSync(new URL("../src/locales/en.json", import.meta.url), "utf8"),
  ) as { delivery: { blocked: object; sheet: { blocked: object } } };
  expect(Object.keys(delivery.sheet.blocked).sort()).toEqual(Object.keys(delivery.blocked).sort());
});
