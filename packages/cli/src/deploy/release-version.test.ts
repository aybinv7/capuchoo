import { compareVersions } from "@capuchoo/core";
import { describe, expect, it } from "vite-plus/test";
import type { AppArtefacts } from "../services/wire.js";
import {
  autoVersionChoice,
  describeTakenVersion,
  describeVersionRequestProblem,
  nextPrerelease,
  nextPublishedCode,
  nextSharedVersion,
  publishedBundleVersions,
  publishedWebVersions,
  resolveReleaseVersion,
} from "./release-version.js";

const ARTEFACTS: AppArtefacts = {
  bundles: [
    { id: "b1", version_name: "0.1.10", platform: "android", flavour: "prod", created_at: "" },
    { id: "b2", version_name: "0.1.11-dev.1", platform: "android", flavour: "dev", created_at: "" },
    { id: "b3", version_name: "0.1.11-dev.3", platform: "android", flavour: "dev", created_at: "" },
    { id: "b4", version_name: "0.1.11-dev.9", platform: "ios", flavour: "dev", created_at: "" },
  ],
  native_builds: [
    {
      id: "n1",
      version_name: "0.1.10",
      version_code: 12,
      platform: "android",
      flavour: "dev",
      created_at: "",
    },
    {
      id: "n2",
      version_name: "0.1.10",
      version_code: 40,
      platform: "android",
      flavour: "prod",
      created_at: "",
    },
  ],
};

const android = publishedBundleVersions(ARTEFACTS, "android");

describe("nextPrerelease", () => {
  it("numbers after the highest prerelease of the next patch", () => {
    expect(nextPrerelease("0.1.10", "dev", android)).toBe("0.1.11-dev.4");
    expect(nextPrerelease("0.1.10", "staging", android)).toBe("0.1.11-staging.1");
    expect(nextPrerelease("0.1.11", "dev", android)).toBe("0.1.12-dev.1");
  });

  it("sorts above what devices run and below the release it precedes", () => {
    const next = nextPrerelease("0.1.10", "dev", android);
    expect(compareVersions(next, "0.1.10")).toBeGreaterThan(0);
    expect(compareVersions(next, "0.1.11-dev.3")).toBeGreaterThan(0);
    expect(compareVersions(next, "0.1.11")).toBeLessThan(0);
  });
});

describe("resolveReleaseVersion", () => {
  const base = { current: "0.1.10", published: android };

  it("keeps package.json without a request, and on prod under auto", () => {
    expect(resolveReleaseVersion({ ...base, request: undefined, environment: "dev" })).toEqual({
      version: "0.1.10",
      origin: null,
    });
    expect(resolveReleaseVersion({ ...base, request: "auto", environment: "prod" }).version).toBe(
      "0.1.10",
    );
  });

  it("bumps semantically, and gives dev a prerelease under auto", () => {
    expect(resolveReleaseVersion({ ...base, request: "minor", environment: "dev" }).version).toBe(
      "0.2.0",
    );
    expect(resolveReleaseVersion({ ...base, request: "auto", environment: "dev" })).toEqual({
      version: "0.1.11-dev.4",
      origin: "next dev build after 0.1.10",
    });
  });
});

describe("an app that builds once for every channel", () => {
  it("takes package.json's version while nothing published reaches it", () => {
    expect(nextSharedVersion("0.2.0", android)).toBe("0.2.0");
    expect(nextSharedVersion("0.1.0", [])).toBe("0.1.0");
  });

  it("follows the highest published version with a patch", () => {
    expect(nextSharedVersion("0.1.10", ["0.1.10", "0.1.9"])).toBe("0.1.11");
    expect(nextSharedVersion("0.1.10", ["0.1.12", "0.1.11"])).toBe("0.1.13");
  });

  it("finishes the version its old prereleases were numbered for", () => {
    expect(nextSharedVersion("0.1.10", android)).toBe("0.1.11");
    expect(compareVersions("0.1.11", "0.1.11-dev.3")).toBeGreaterThan(0);
  });

  it("never names a build after a channel, not even from package.json", () => {
    expect(nextSharedVersion("1.5.0-dev.3", ["1.4.0"])).toBe("1.5.0");
    expect(nextSharedVersion("1.5.0-dev.3", ["1.5.0"])).toBe("1.5.1");
  });

  it("gives every channel the same next version under auto", () => {
    const next = (environment: "dev" | "staging" | "prod") =>
      resolveReleaseVersion({
        current: "0.1.10",
        published: ["0.1.10"],
        request: "auto",
        environment,
        sharedBuilds: true,
      });
    expect(next("dev")).toEqual({ version: "0.1.11", origin: "next version, for every channel" });
    expect(next("prod")).toEqual(next("dev"));
  });

  it("offers auto on prod too", () => {
    expect(autoVersionChoice("prod", false)).toEqual([]);
    expect(autoVersionChoice("prod", true)).toHaveLength(1);
    expect(autoVersionChoice("dev", false)[0]?.hint).toBe("next dev prerelease");
  });
});

describe("exact versions", () => {
  it("publishes a tag's version as given", () => {
    expect(
      resolveReleaseVersion({
        current: "0.1.10",
        published: [],
        request: "v1.2.0",
        environment: "prod",
      }),
    ).toEqual({ version: "1.2.0", origin: "given" });
  });

  it("accepts keywords and versions, and names anything else", () => {
    expect(describeVersionRequestProblem("auto")).toBeNull();
    expect(describeVersionRequestProblem("v1.2.3-rc.1")).toBeNull();
    expect(describeVersionRequestProblem("latest")).toContain('"latest" is none of them');
  });
});

describe("nextPublishedCode", () => {
  it("follows the highest build of the same flavour and platform", () => {
    expect(nextPublishedCode(ARTEFACTS, "android", "dev")).toBe(13);
    expect(nextPublishedCode(ARTEFACTS, "android", "prod")).toBe(41);
    expect(nextPublishedCode(ARTEFACTS, "android", "staging")).toBe(1);
    expect(nextPublishedCode(null, "android", "dev")).toBe(1);
  });

  it("counts every flavour together for an app that shares its builds", () => {
    expect(nextPublishedCode(ARTEFACTS, "android", "dev", 41)).toBe(41);
    expect(nextPublishedCode(null, "android", "dev", 41)).toBe(41);
    const shared: AppArtefacts = {
      bundles: [],
      native_builds: [
        ...ARTEFACTS.native_builds,
        { ...ARTEFACTS.native_builds[0]!, id: "n3", version_code: 41, shared_code: true },
      ],
    };
    expect(nextPublishedCode(shared, "android", "prod", 41)).toBe(42);
  });
});

describe("describeTakenVersion", () => {
  const input = { kind: "ota" as const, platform: "android" as const, artefacts: ARTEFACTS };

  it("refuses an OTA version the server holds, before anything is built", () => {
    expect(describeTakenVersion({ ...input, version: "0.1.10", environment: "prod" })).toBe(
      "Version 0.1.10 is already published for android. Raise the version in package.json, or pass -v patch.",
    );
    expect(
      describeTakenVersion({ ...input, version: "0.1.11-dev.3", environment: "dev" }),
    ).toContain("-v auto");
  });

  it("allows a free version, another platform's, and native builds", () => {
    expect(describeTakenVersion({ ...input, version: "0.1.12", environment: "prod" })).toBeNull();
    expect(
      describeTakenVersion({ ...input, version: "0.1.11-dev.9", environment: "dev" }),
    ).toBeNull();
    expect(
      describeTakenVersion({ ...input, kind: "native", version: "0.1.10", environment: "prod" }),
    ).toBeNull();
  });
});

describe("publishedWebVersions", () => {
  it("numbers the next OTA after an APK's built-in web version too", () => {
    const withNative: AppArtefacts = {
      bundles: [
        {
          id: "b1",
          version_name: "3.0.1-dev.2",
          platform: "android",
          flavour: "dev",
          created_at: "",
        },
      ],
      native_builds: [
        {
          id: "n1",
          version_name: "3.0.1-dev.3",
          version_code: 13,
          platform: "android",
          flavour: "dev",
          created_at: "",
        },
        {
          id: "n2",
          version_name: "3.0.1-dev.7",
          version_code: 14,
          platform: "ios",
          flavour: "dev",
          created_at: "",
        },
      ],
    };
    const published = publishedWebVersions(withNative, "android");
    expect(published.sort()).toEqual(["3.0.1-dev.2", "3.0.1-dev.3"]);
    expect(nextPrerelease("3.0.0", "dev", published)).toBe("3.0.1-dev.4");
  });
});
