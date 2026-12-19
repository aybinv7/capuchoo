import { describe, expect, it } from "vite-plus/test";
import type { IconLookup } from "./app-icon-source.js";
import { planIconSync, serverIcon, type ServerIcon } from "./app-icon-sync.js";

const found: IconLookup = {
  found: true,
  icon: {
    file: "build/prod/assets/icon-only.png",
    bytes: new Uint8Array(),
    sha256: "a".repeat(64),
    info: { format: "png", contentType: "image/png", width: 1024, height: 1024, bytes: 2048 },
  },
};
const none: ServerIcon = { sha256: null, source: null, external: false, role: "admin" };
const byDeploy: ServerIcon = { ...none, sha256: "b".repeat(64), source: "cli" };

function plan(
  server: ServerIcon,
  options: { environment?: "dev" | "prod"; explicit?: boolean; lookup?: IconLookup } = {},
) {
  return planIconSync({
    lookup: options.lookup ?? found,
    server,
    environment: options.environment ?? "prod",
    explicit: options.explicit ?? false,
  });
}

describe("planIconSync", () => {
  it("sets the icon from any flavour when the app has none", () => {
    expect(plan(none, { environment: "dev" }).action).toBe("upload");
  });

  it("follows the prod artwork once a deploy has set it, and leaves other flavours alone", () => {
    expect(plan(byDeploy, { environment: "prod" }).action).toBe("upload");
    expect(plan(byDeploy, { environment: "dev" })).toMatchObject({ action: "skip", loud: false });
  });

  it("never lets a deploy replace an icon chosen in the dashboard or an external URL", () => {
    expect(plan({ ...byDeploy, source: "dashboard" }).action).toBe("skip");
    expect(plan({ ...none, external: true }).action).toBe("skip");
  });

  it("replaces anything when asked explicitly, but not with the same bytes", () => {
    expect(plan({ ...byDeploy, source: "dashboard" }, { explicit: true }).action).toBe("upload");
    expect(plan({ ...byDeploy, sha256: "a".repeat(64) }, { explicit: true })).toMatchObject({
      action: "skip",
      loud: true,
    });
  });

  it("skips quietly for a role that cannot set it", () => {
    expect(plan({ ...none, role: "developer" })).toMatchObject({ action: "skip", loud: false });
  });

  it("speaks up about missing artwork only when the app has no icon, and always about bad artwork", () => {
    const missing: IconLookup = { found: false, kind: "missing", reason: "no icon" };
    const unusable: IconLookup = { found: false, kind: "unusable", reason: "not square" };
    expect(plan(none, { lookup: missing })).toMatchObject({ action: "skip", loud: true });
    expect(plan(byDeploy, { lookup: missing })).toMatchObject({ action: "skip", loud: false });
    expect(plan(byDeploy, { lookup: unusable })).toMatchObject({ action: "skip", loud: true });
  });
});

describe("serverIcon", () => {
  it("tells an upload from an external URL", () => {
    expect(serverIcon({ icon_url: "https://x/icon.png" }).external).toBe(true);
    expect(
      serverIcon({ icon_url: "https://srv/api/apps/1/icon?v=1", icon_sha256: "c".repeat(64) })
        .external,
    ).toBe(false);
    expect(serverIcon(undefined)).toEqual({
      sha256: null,
      source: null,
      external: false,
      role: null,
    });
  });
});
