import type { Command } from "@oclif/core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { fakeServer } from "../../test/fake-server.js";
import { throwawayApp } from "../../test/throwaway-app.js";
import { executeDeploy } from "./execute.js";

type Options = Parameters<typeof executeDeploy>[0];

let app: ReturnType<typeof throwawayApp>;
let server: Awaited<ReturnType<typeof fakeServer>>;
let printed: string[];

beforeEach(async () => {
  app = throwawayApp();
  server = await fakeServer();
  printed = [];
  vi.stubEnv("CAPUCHOO_ENDPOINT", server.endpoint);
  vi.stubEnv("CAPUCHOO_API_KEY", "test");
  vi.spyOn(process, "cwd").mockReturnValue(app.appDir);
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  process.exitCode = undefined;
  await server.close();
  app.remove();
});

async function deploy(kind: Options["kind"], flags: Partial<Options["flags"]> = {}) {
  const command = {
    log: (line: string) => printed.push(line),
    error: (message: string) => {
      throw new Error(message);
    },
  } as unknown as Command;
  await executeDeploy({
    kind,
    command,
    flags: {
      channel: "dev",
      version: "minor",
      yes: true,
      json: true,
      "dry-run": true,
      "skip-assets": false,
      "skip-build": false,
      verbose: false,
      ...(kind === "native" ? { platform: "android", type: "debug" } : {}),
      ...flags,
    } as Options["flags"],
  });
  return JSON.parse(printed.at(-1)!);
}

describe("a dry run", () => {
  it("packages a web bundle outside the project and leaves no trace in it", async () => {
    const result = await deploy("ota");

    expect(result).toMatchObject({ ok: true, version: "1.1.0", dryRun: true, uploaded: false });
    expect(app.status()).toBe("");
    expect(result.artifact.path.startsWith(app.appDir)).toBe(false);
    expect(fs.statSync(result.artifact.path).size).toBe(result.artifact.bytes);
    expect(path.dirname(path.dirname(result.artifact.path))).toBe(os.tmpdir());
    fs.rmSync(path.dirname(result.artifact.path), { recursive: true });
    expect(server.refused).toEqual([]);
  });

  it("builds a native app with the new version and leaves no trace in the project", async () => {
    const result = await deploy("native");

    expect(result).toMatchObject({ ok: true, version: "1.1.0", dryRun: true, uploaded: false });
    expect(fs.readFileSync(result.artifact.path, "utf8")).toContain('versionName "1.1.0"');
    expect(app.status()).toBe("");
    expect(server.refused).toEqual([]);
  });

  it("leaves no trace when the build fails halfway", async () => {
    app.write("fail-gradle", "");
    app.commit();
    const result = await deploy("native");

    expect(result.ok).toBe(false);
    expect(result.error).toContain("Compilation failed");
    expect(app.status()).toBe("");
  });

  it("keeps changes that were already there", async () => {
    app.write("package.json", `{\n  "name": "acme",\n  "version": "1.4.0"\n}\n`);
    app.write("android/app/src/main/res/mipmap-hdpi/ic_launcher.png", "my new icon");
    const before = app.status();
    await deploy("native");

    expect(app.status()).toBe(before);
    const icon = path.join(app.appDir, "android/app/src/main/res/mipmap-hdpi/ic_launcher.png");
    expect(fs.readFileSync(icon, "utf8")).toBe("my new icon");
  });
});

describe("a deploy that is refused by the server", () => {
  it("leaves the project as it was, but for the bundle it could not send", async () => {
    const result = await deploy("ota", { "dry-run": false });

    expect(result.ok).toBe(false);
    expect(server.refused.length).toBeGreaterThan(0);
    expect(app.status()).toBe("?? capuchoo-bundle-com.acme.app-1.1.0.zip\n");
  });
});
