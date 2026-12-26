import { describe, expect, it } from "vite-plus/test";
import type { BundleArtefact, ChannelDetail, NativeArtefact } from "../services/wire.js";
import { requireProductionName } from "./production-name.js";
import { describePromotion, planPromotion } from "./promotion.js";
import { promotionTarget } from "./promotion-target.js";

const CERT = "a".repeat(64);

function native(overrides: Partial<NativeArtefact> = {}): NativeArtefact {
  return {
    id: "n-46",
    version_name: "1.5.0-dev.1",
    version_code: 46,
    platform: "android",
    flavour: "dev",
    created_at: "2026-12-26T00:00:00Z",
    signing_cert_sha256: CERT,
    shared_code: true,
    ...overrides,
  };
}

function bundle(overrides: Partial<BundleArtefact> = {}): BundleArtefact {
  return {
    id: "b-2",
    version_name: "1.5.0-dev.2",
    platform: "android",
    flavour: "dev",
    created_at: "2026-12-26T00:00:00Z",
    min_native_version: 46,
    ...overrides,
  };
}

function channel(
  environment: "dev" | "staging" | "prod",
  serves: { bundle?: BundleArtefact; native?: NativeArtefact } = {},
  overrides: Partial<ChannelDetail> = {},
): ChannelDetail {
  return {
    id: `c-${environment}`,
    name: environment,
    app_id: "app",
    environment,
    public: false,
    created_at: "2026-12-01T00:00:00Z",
    kind: "release",
    current_bundle_id: serves.bundle?.id ?? null,
    current_native_id: serves.native?.id ?? null,
    current_bundle: serves.bundle ?? null,
    current_native: serves.native ?? null,
    ...overrides,
  };
}

const old = native({ id: "n-12", version_name: "1.4.0", version_code: 12, flavour: "prod" });
const source = channel("dev", { bundle: bundle(), native: native() });
const prod = channel("prod", { native: old });

describe("promotionTarget", () => {
  const staging = channel("staging");
  const client = channel("prod", {}, { id: "c-acme", name: "prod-acme", kind: "client" });

  it("is the next release channel, or the one named", () => {
    expect(promotionTarget(source, [source, staging, prod]).name).toBe("staging");
    expect(promotionTarget(source, [source, client, prod]).name).toBe("prod");
    expect(promotionTarget(source, [source, staging, prod], "prod").name).toBe("prod");
  });

  it("asks which when the next environment has several", () => {
    const beta = channel("staging", {}, { id: "c-beta", name: "beta" });
    expect(() => promotionTarget(source, [source, staging, beta])).toThrow(
      "staging, beta. Name one with --to",
    );
  });

  it("refuses the end of the path, itself, a client channel and an unknown name", () => {
    expect(() => promotionTarget(prod, [source, prod])).toThrow("No release channel comes after");
    expect(() => promotionTarget(source, [source, prod], "dev")).toThrow("promoting from");
    expect(() => promotionTarget(source, [source, client], "prod-acme")).toThrow("client channel");
    expect(() => promotionTarget(client, [prod, client])).toThrow("client channel");
    expect(() => promotionTarget(source, [source, prod], "nope")).toThrow("does not exist");
  });
});

describe("planPromotion", () => {
  it("moves the native build with the bundle that needs it", () => {
    const plan = planPromotion({ source, target: prod, only: "both", sharedFrom: 46 });
    expect(plan).toMatchObject({ bundle: { id: "b-2" }, native: { id: "n-46" }, refusal: null });
    expect(describePromotion(plan, prod)).toEqual([
      "native  1.4.0 (build 12) -> 1.5.0-dev.1 (build 46)",
      "bundle  nothing -> 1.5.0-dev.2",
    ]);
  });

  it("says why the bundle cannot go alone", () => {
    const plan = planPromotion({ source, target: prod, only: "ota", sharedFrom: 46 });
    expect(plan.native).toBeNull();
    expect(plan.refusal?.reason).toBe("native-gate");
  });

  it("is refused for an app that builds per channel", () => {
    const plan = planPromotion({ source, target: prod, only: "both", sharedFrom: null });
    expect(plan.refusal?.reason).toBe("flavour-mismatch");
  });

  it("leaves out what the target serves already", () => {
    const ahead = channel("prod", { native: native(), bundle: bundle() });
    const plan = planPromotion({ source, target: ahead, only: "both", sharedFrom: 46 });
    expect(plan).toEqual({ bundle: null, native: null, refusal: null });
    expect(describePromotion(plan, ahead)).toEqual([]);
  });
});

describe("requireProductionName", () => {
  const ask = false;

  it("lets every other channel through", async () => {
    expect(
      await requireProductionName({ channel: channel("staging"), given: undefined, ask }),
    ).toBe(null);
  });

  it("wants production's name typed out where nobody can be asked", async () => {
    expect(await requireProductionName({ channel: prod, given: undefined, ask })).toContain(
      "Pass --confirm prod",
    );
    expect(await requireProductionName({ channel: prod, given: "Prod", ask })).toContain(
      'exactly "prod"',
    );
    expect(await requireProductionName({ channel: prod, given: "prod", ask })).toBeNull();
  });
});
