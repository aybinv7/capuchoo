import { describe, expect, test } from "vite-plus/test";
import { offerOf } from "../src/shared/updates/offer.js";

const SHA = "a".repeat(64);
const native = {
  kind: "native",
  version: "0.7.0",
  versionCode: 7,
  required: false,
  fileSize: 12_000_000,
  checksum: SHA,
  releaseNotes: "  Faster replay \n",
} as const;

describe("what is worth offering", () => {
  test("an optional build no newer than the web version running is nothing to the person", () => {
    expect(offerOf({ ...native, version: "0.5.0" }, "0.6.0")).toBeNull();
    expect(offerOf({ ...native, version: "0.6.0" }, "0.6.0")).toBeNull();
    expect(offerOf(null, "0.6.0")).toBeNull();
  });

  test("a required build is offered whatever runs, because later bundles wait for it", () => {
    expect(offerOf({ ...native, version: "0.5.0", required: true }, "0.6.0")).toMatchObject({
      version: "0.5.0",
      required: true,
    });
  });

  test("a newer build carries its file and what is new in it", () => {
    expect(offerOf(native, "0.6.0")).toEqual({
      kind: "native",
      version: "0.7.0",
      required: false,
      notes: "Faster replay",
      apk: { code: 7, bytes: 12_000_000, sha256: SHA },
    });
  });

  test("a checksum that is not a SHA-256 is not checked against the file", () => {
    expect(offerOf({ ...native, checksum: "crc" }, "0.6.0")?.apk?.sha256).toBeNull();
  });

  test("a web bundle is offered as it comes, a rolled-back one included", () => {
    const bundle = { kind: "ota", version: "0.5.9", required: false, downgrade: true } as const;
    expect(offerOf(bundle, "0.6.0")).toMatchObject({ kind: "bundle", apk: null, notes: null });
  });
});
