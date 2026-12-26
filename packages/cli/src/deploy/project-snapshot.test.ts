import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describeRestored, restoreProject, snapshotProject } from "./project-snapshot.js";

const PKG = (version: string) => `{\n  "name": "app",\n  "version": "${version}"\n}\n`;
const CODES = `{\n  "dev": 1,\n  "staging": 6,\n  "prod": 1\n}\n`;
const GRADLE = (code: number, name: string) => `versionCode ${code}\nversionName "${name}"\n`;
const RES = "android/app/src/main/res";

let appDir: string;

beforeEach(() => {
  appDir = fs.mkdtempSync(path.join(os.tmpdir(), "capuchoo-snapshot-"));
  write("package.json", PKG("6.0.0"));
  write("version-code.json", CODES);
});
afterEach(() => fs.rmSync(appDir, { recursive: true, force: true }));

function write(name: string, content: string | Buffer) {
  fs.mkdirSync(path.dirname(path.join(appDir, name)), { recursive: true });
  fs.writeFileSync(path.join(appDir, name), content);
}
const read = (name: string) => fs.readFileSync(path.join(appDir, name), "utf8");
const exists = (name: string) => fs.existsSync(path.join(appDir, name));
const snapshot = (paths: { versionCodeFile?: string; androidDir?: string } = {}) =>
  snapshotProject({
    appDir,
    versionCodeFile: "version-code.json",
    androidDir: "android",
    iosDir: "ios",
    ...paths,
  });

describe("putting a project back", () => {
  it("restores the version, the build numbers and the native project", () => {
    write("android/app/build.gradle", GRADLE(6, "0.4.0"));
    write("android/app/src/main/AndroidManifest.xml", "<manifest />");
    write("ios/App/App/Info.plist", "<plist />");
    const before = snapshot();
    write("package.json", PKG("7.0.0"));
    write("version-code.json", `{"prod":9}`);
    write("android/app/build.gradle", GRADLE(8, "0.5.1"));
    write("android/app/src/main/AndroidManifest.xml", "<manifest></manifest>");
    write("ios/App/App/Info.plist", "<plist></plist>");

    expect(restoreProject(before).sort()).toEqual([
      "android/app/build.gradle",
      "android/app/src/main/AndroidManifest.xml",
      "ios/App/App/Info.plist",
      "package.json",
      "version-code.json",
    ]);
    expect(read("package.json")).toBe(PKG("6.0.0"));
    expect(read("version-code.json")).toBe(CODES);
    expect(read("android/app/build.gradle")).toBe(GRADLE(6, "0.4.0"));
    expect(restoreProject(before)).toEqual([]);
  });

  it("restores redrawn icons byte for byte, and removes the ones that were added", () => {
    const icon = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xfe]);
    write(`${RES}/mipmap-hdpi/ic_launcher.png`, icon);
    const before = snapshot();
    write(`${RES}/mipmap-hdpi/ic_launcher.png`, "redrawn");
    write(`${RES}/mipmap-xxhdpi/ic_launcher_round.png`, "added");
    write(`${RES}/drawable/splash.png`, "added");

    expect(restoreProject(before)).toHaveLength(3);
    expect(fs.readFileSync(path.join(appDir, RES, "mipmap-hdpi/ic_launcher.png"))).toEqual(icon);
    expect(exists(`${RES}/mipmap-xxhdpi/ic_launcher_round.png`)).toBe(false);
    expect(exists(`${RES}/drawable/splash.png`)).toBe(false);
  });

  it("never touches a file a deploy does not write", () => {
    const before = snapshot();
    write(`${RES}/drawable/new_drawing.xml`, "<vector />");
    write("android/app/src/main/java/NewPlugin.java", "class NewPlugin {}");
    write("src/main.ts", "edited meanwhile");

    expect(restoreProject(before)).toEqual([]);
    expect(exists(`${RES}/drawable/new_drawing.xml`)).toBe(true);
    expect(exists("android/app/src/main/java/NewPlugin.java")).toBe(true);
  });

  it("leaves an unchanged file unwritten", () => {
    const before = snapshot();
    const { mtimeMs } = fs.statSync(path.join(appDir, "package.json"));
    expect(restoreProject(before)).toEqual([]);
    expect(fs.statSync(path.join(appDir, "package.json")).mtimeMs).toBe(mtimeMs);
  });

  it("deletes a file the deploy created, and writes back one it removed", () => {
    fs.rmSync(path.join(appDir, "version-code.json"));
    write("android/variables.gradle", "ext {}");
    const before = snapshot();
    write("version-code.json", CODES);
    fs.rmSync(path.join(appDir, "android"), { recursive: true });

    expect(restoreProject(before).sort()).toEqual([
      "android/variables.gradle",
      "version-code.json",
    ]);
    expect(exists("version-code.json")).toBe(false);
    expect(read("android/variables.gradle")).toBe("ext {}");
  });

  it("follows the project's own paths", () => {
    write("build/codes.json", CODES);
    write("native/app/build.gradle", GRADLE(1, "1.0.0"));
    const before = snapshot({ versionCodeFile: "build/codes.json", androidDir: "native" });
    write("build/codes.json", "{}");
    write("native/app/build.gradle", GRADLE(2, "2.0.0"));

    expect(restoreProject(before)).toEqual(["build/codes.json", "native/app/build.gradle"]);
  });
});

describe("saying what was put back", () => {
  it("names a few files and counts the rest", () => {
    expect(describeRestored(["a"])).toBe("a was restored");
    expect(describeRestored(["a", "b"])).toBe("a and b were restored");
    expect(describeRestored(["a", "b", "c", "d"])).toBe("a, b, c and d were restored");
    expect(describeRestored(["a", "b", "c", "d", "e"])).toBe(
      "a, b, c and 2 other files were restored",
    );
  });
});
