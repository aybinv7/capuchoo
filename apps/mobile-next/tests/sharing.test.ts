import { describe, expect, test } from "vite-plus/test";
import { deleteAccount, upsertAccount } from "../src/domains/accounts/accounts.repository.js";
import type { Channel } from "../src/domains/catalog/catalog.repository.js";
import { linkBlock, shareOptions, type SharedBuild } from "../src/domains/sharing/shareOptions.js";
import {
  addShareLink,
  listShareLinks,
  removeShareLink,
  saveShareLinks,
  toShareLink,
} from "../src/domains/sharing/sharing.repository.js";
import type { ServerShareLink } from "../src/shared/api/shareLinks.js";
import { migratedDatabase } from "./support/database.js";

const AT = "2026-12-19T10:00:00.000Z";
const ACCOUNT = "https://one.test#u1";
const APP = "app1";

function link(id: string, change: Partial<ServerShareLink> = {}): ServerShareLink {
  return {
    id,
    url: `https://one.test/api/share/${id}`,
    target: "channel",
    channel_id: "c1",
    channel_name: "production",
    native_id: null,
    version_name: "1.4.2",
    version_code: 142,
    environment: "prod",
    created_at: AT,
    created_by: "a@one.test",
    expires_at: "2026-12-26T10:00:00.000Z",
    downloads: 0,
    last_download_at: null,
    ...change,
  };
}

function channel(id: string, change: Partial<Channel> = {}): Channel {
  return {
    account_id: ACCOUNT,
    id,
    app_id: APP,
    name: id,
    environment: "dev",
    kind: "release",
    base_channel_id: null,
    paused: 0,
    current_native_id: "n1",
    current_bundle_id: null,
    updated_at: AT,
    devices: 0,
    active_24h: 0,
    on_current: 0,
    installs_24h: 0,
    failures_24h: 0,
    ...change,
  };
}

function build(id: string, change: Partial<SharedBuild> = {}): SharedBuild {
  return {
    id,
    version_name: "1.4.2",
    version_code: 142,
    flavour: null,
    size_bytes: 10,
    sha256: null,
    ...change,
  };
}

describe("share links on the phone", () => {
  async function database() {
    const db = await migratedDatabase();
    await upsertAccount(
      db,
      { id: ACCOUNT, endpoint: "https://one.test", userId: "u1", email: "a@one.test" },
      AT,
    );
    return db;
  }
  const row = (id: string, change?: Partial<ServerShareLink>, app = APP) =>
    toShareLink(ACCOUNT, app, link(id, change));

  test("a sync replaces one app's links and leaves the other apps' alone", async () => {
    const db = await database();
    await saveShareLinks(db, ACCOUNT, "app2", [row("other", {}, "app2")]);
    await saveShareLinks(db, ACCOUNT, APP, [row("a"), row("b")]);
    await saveShareLinks(db, ACCOUNT, APP, [row("b", { downloads: 3 })]);

    expect(await listShareLinks(db, ACCOUNT, APP)).toMatchObject([{ id: "b", downloads: 3 }]);
    expect(await listShareLinks(db, ACCOUNT, "app2")).toHaveLength(1);
  });

  test("a new link is listed first, once, and one turned off is gone", async () => {
    const db = await database();
    await saveShareLinks(db, ACCOUNT, APP, [row("old")]);
    const made = row("new", { created_at: "2026-12-20T10:00:00.000Z" });
    await addShareLink(db, made);
    await addShareLink(db, made);
    expect((await listShareLinks(db, ACCOUNT, APP)).map((l) => l.id)).toEqual(["new", "old"]);

    await removeShareLink(db, ACCOUNT, "new");
    expect((await listShareLinks(db, ACCOUNT, APP)).map((l) => l.id)).toEqual(["old"]);
  });

  test("a link this role may not hand out is kept without its address", async () => {
    const db = await database();
    await saveShareLinks(db, ACCOUNT, APP, [row("a", { url: null })]);
    expect((await listShareLinks(db, ACCOUNT, APP))[0]?.url).toBeNull();
  });

  test("signing out of an account takes its links", async () => {
    const db = await database();
    await saveShareLinks(db, ACCOUNT, APP, [row("a")]);
    await deleteAccount(db, ACCOUNT);
    expect(await listShareLinks(db, ACCOUNT, APP)).toEqual([]);
  });
});

describe("what can be shared", () => {
  test("the app offers what its channels serve, production first and client channels last", () => {
    const options = shareOptions(
      [
        channel("client", { kind: "client", environment: "prod" }),
        channel("dev"),
        channel("prod", { environment: "prod" }),
        channel("empty", { current_native_id: null }),
        channel("ios", { current_native_id: "not-android" }),
      ],
      [build("n1")],
      null,
    );
    expect(options.map((option) => option.key)).toEqual([
      "channel:prod",
      "channel:dev",
      "channel:client",
    ]);
  });

  test("an app no channel serves offers its newest build", () => {
    const options = shareOptions([], [build("newest"), build("older")], null);
    expect(options.map((option) => option.key)).toEqual(["build:newest"]);
    expect(shareOptions([], [], null)).toEqual([]);
  });

  test("a build offers itself, then only the channels that serve it", () => {
    const options = shareOptions(
      [channel("a", { current_native_id: "n2" }), channel("b"), channel("c", { paused: 1 })],
      [build("n2"), build("n1", { flavour: "dev" })],
      build("n1", { flavour: "dev" }),
    );
    expect(options.map((option) => option.key)).toEqual(["build:n1", "channel:b", "channel:c"]);
    expect(options[0]?.environment).toBe("dev");
  });

  test("a build whose catalogue was never synced can still be shared", () => {
    expect(shareOptions([], [], build("from-library"))).toMatchObject([
      { target: "build", id: "from-library" },
    ]);
  });

  test.each([
    ["viewer", "dev", false, "role"],
    ["tester", "prod", false, "role"],
    ["developer", "dev", false, null],
    ["developer", null, false, null],
    ["developer", "prod", false, "prodRole"],
    ["admin", "prod", false, null],
    ["admin", "prod", true, "paused"],
  ] as const)("a %s sharing %s (paused: %s) is told %s", (role, environment, paused, block) => {
    expect(linkBlock({ environment, paused }, role, "admin")).toBe(block);
  });

  test("an app that lets developers deliver to production lets them share it", () => {
    expect(linkBlock({ environment: "prod", paused: false }, "developer", "developer")).toBeNull();
  });
});
