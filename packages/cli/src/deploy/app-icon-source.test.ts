import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { findFlavourIcon } from "./app-icon-source.js";

const be32 = (value: number) => [
  (value >>> 24) & 0xff,
  (value >>> 16) & 0xff,
  (value >>> 8) & 0xff,
  value & 0xff,
];

function png(width: number, height: number): Buffer {
  return Buffer.from([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...be32(13),
    0x49,
    0x48,
    0x44,
    0x52,
    ...be32(width),
    ...be32(height),
    8,
    6,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    ...be32(0),
    0x49,
    0x45,
    0x4e,
    0x44,
    0,
    0,
    0,
    0,
  ]);
}

let appDir: string;
let assets: string;

beforeEach(() => {
  appDir = fs.mkdtempSync(path.join(os.tmpdir(), "capuchoo-icon-"));
  assets = path.join(appDir, "build", "prod", "assets");
  fs.mkdirSync(assets, { recursive: true });
});
afterEach(() => {
  fs.rmSync(appDir, { recursive: true, force: true });
});

const lookUp = (assetPath: string | null = assets) =>
  findFlavourIcon({ appDir, assetPath, declaredAssetPath: "build/prod/assets" });

describe("findFlavourIcon", () => {
  it("prefers icon-only over the older icon name, and hashes what it read", () => {
    fs.writeFileSync(path.join(assets, "icon.png"), png(512, 512));
    fs.writeFileSync(path.join(assets, "icon-only.png"), png(1024, 1024));
    expect(lookUp()).toMatchObject({
      found: true,
      icon: {
        file: "build/prod/assets/icon-only.png",
        info: { width: 1024 },
        sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
      },
    });
  });

  it("says what to put where when there is no artwork", () => {
    expect(lookUp(null)).toMatchObject({ found: false, kind: "missing" });
    expect(lookUp()).toMatchObject({
      found: false,
      kind: "missing",
      reason: expect.stringContaining("icon-only.png"),
    });
  });

  it("explains an SVG-only directory and refuses artwork the server would refuse", () => {
    fs.writeFileSync(path.join(assets, "icon-only.svg"), "<svg/>");
    expect(lookUp()).toMatchObject({ found: false, reason: expect.stringContaining("SVG") });
    fs.writeFileSync(path.join(assets, "icon-only.png"), png(1024, 512));
    expect(lookUp()).toMatchObject({ found: false, kind: "unusable" });
  });

  it("never picks an adaptive foreground as the app's face", () => {
    fs.writeFileSync(path.join(assets, "icon-foreground.png"), png(1024, 1024));
    expect(lookUp()).toMatchObject({ found: false, kind: "missing" });
  });
});
