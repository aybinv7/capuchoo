import { describe, expect, it } from "vite-plus/test";
import { canPoint, type PointerArtefact, type PointerChannel } from "./channel-pointer.js";
import { nextBuildNumber } from "./shared-builds.js";

const CERT = "a".repeat(64);
const OTHER_CERT = "b".repeat(64);
const SHARED_FROM = 46;

const prod: PointerChannel = {
  appId: "app-1",
  name: "prod",
  environment: "prod",
  kind: "release",
  currentNativeCode: 45,
  currentSigningCert: CERT,
  currentBundleGate: null,
  currentVersion: { versionName: "1.4.0", versionCode: 45 },
};

const devBuild: PointerArtefact = {
  appId: "app-1",
  kind: "native",
  platform: "android",
  flavour: "dev",
  versionName: "1.5.0-dev.1",
  versionCode: 46,
  signingCert: CERT,
};

const devBundle: PointerArtefact = {
  appId: "app-1",
  kind: "ota",
  platform: "android",
  flavour: "dev",
  versionName: "1.5.0-dev.2",
};

const promote = (
  artefact: PointerArtefact,
  channel: PointerChannel = prod,
  rest: { rollback?: boolean; servedHere?: boolean } = {},
) => canPoint({ channel, artefact, sharedBuildsFrom: SHARED_FROM, ...rest });

describe("a build of another flavour", () => {
  it("is refused unless the app builds once for every channel", () => {
    for (const sharedBuildsFrom of [undefined, null]) {
      expect(canPoint({ channel: prod, artefact: devBuild, sharedBuildsFrom })).toMatchObject({
        ok: false,
        reason: "flavour-mismatch",
      });
    }
    expect(promote(devBuild)).toEqual({ ok: true, direction: "forward" });
    expect(promote(devBundle)).toEqual({ ok: true, direction: "forward" });
  });

  it("still has to declare its flavour, and belong to the app", () => {
    expect(promote({ ...devBuild, flavour: null })).toMatchObject({ reason: "unflavoured" });
    expect(promote({ ...devBuild, appId: "app-2" })).toMatchObject({ reason: "other-app" });
  });

  it("moves only when its number was counted for every flavour", () => {
    expect(promote({ ...devBuild, versionCode: 45 })).toMatchObject({
      ok: false,
      reason: "before-shared-numbers",
      message: expect.stringContaining("start at 46"),
    });
  });

  it("must carry the certificate of what the channel serves", () => {
    expect(promote({ ...devBuild, signingCert: OTHER_CERT })).toMatchObject({
      reason: "signed-differently",
    });
    expect(promote({ ...devBuild, signingCert: null })).toMatchObject({
      reason: "signed-differently",
    });
    expect(
      promote({ ...devBuild, signingCert: null }, { ...prod, currentSigningCert: null }),
    ).toEqual({ ok: true, direction: "forward" });
  });

  it("never moves a channel back without a rollback", () => {
    const ahead = { ...prod, currentVersion: { versionName: "1.6.0", versionCode: 50 } };
    expect(promote(devBuild, ahead)).toMatchObject({ reason: "downgrade-needs-rollback" });
  });

  it("is a rollback only for a channel that served it", () => {
    const ahead = { ...prod, currentVersion: { versionName: "1.6.0", versionCode: 50 } };
    expect(promote(devBuild, ahead, { rollback: true })).toMatchObject({
      reason: "never-served-here",
    });
    expect(promote(devBuild, ahead, { rollback: true, servedHere: true })).toEqual({
      ok: true,
      direction: "downgrade",
    });
  });
});

describe("the minimum native build of a promoted bundle", () => {
  it("is refused when it was counted for one flavour, even if the channel looks past it", () => {
    expect(promote({ ...devBundle, minNativeVersion: 40 })).toMatchObject({
      ok: false,
      reason: "before-shared-numbers",
      message: expect.stringContaining("--min-native 46"),
    });
  });

  it("waits for the native build it names", () => {
    expect(promote({ ...devBundle, minNativeVersion: 46 })).toMatchObject({
      reason: "native-gate",
    });
    expect(
      promote({ ...devBundle, minNativeVersion: 46 }, { ...prod, currentNativeCode: 46 }),
    ).toEqual({ ok: true, direction: "forward" });
  });

  it("still refuses a version name", () => {
    expect(promote({ ...devBundle, minNativeVersion: "2.4.0" })).toMatchObject({
      reason: "native-gate",
    });
  });

  it("leaves a channel's own flavour to the ordinary rule", () => {
    expect(promote({ ...devBundle, flavour: "prod", minNativeVersion: 40 })).toEqual({
      ok: true,
      direction: "forward",
    });
  });
});

describe("nextBuildNumber", () => {
  const builds = [
    { platform: "android", flavour: "dev", version_code: 45 },
    { platform: "android", flavour: "prod", version_code: 12 },
    { platform: "ios", flavour: "prod", version_code: 90 },
  ];
  const android = (flavour: string, sharedFrom?: number | null) => ({
    platform: "android",
    flavour,
    sharedFrom,
  });

  it("counts each flavour alone by default", () => {
    expect(nextBuildNumber(builds, android("dev"))).toBe(46);
    expect(nextBuildNumber(builds, android("prod", null))).toBe(13);
    expect(nextBuildNumber([], android("dev"))).toBe(1);
  });

  it("starts at the shared number, then counts every flavour together", () => {
    expect(nextBuildNumber(builds, android("prod", 91))).toBe(91);
    const later = [
      ...builds,
      { platform: "android", flavour: "dev", version_code: 91, shared_code: true },
    ];
    expect(nextBuildNumber(later, android("prod", 91))).toBe(92);
  });

  it("stays above the shared builds after the app goes back to a build per flavour", () => {
    const later = [
      ...builds,
      { platform: "android", flavour: "dev", version_code: 91, shared_code: true },
    ];
    expect(nextBuildNumber(later, android("prod", null))).toBe(92);
  });
});
