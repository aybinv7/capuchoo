import { describe, expect, test } from "vite-plus/test";
import { toSnapshot } from "../src/domains/accounts/accounts.mappers.js";
import {
  deleteAccount,
  saveSnapshot,
  upsertAccount,
} from "../src/domains/accounts/accounts.repository.js";
import {
  servingChannels,
  toCatalog,
  toChannelEvents,
} from "../src/domains/catalog/catalog.mappers.js";
import {
  applyChannelPointers,
  findChannel,
  findStats,
  listBundles,
  listChannelEvents,
  listChannels,
  listNatives,
  listServedChannels,
  saveCatalog,
  saveChannelEvents,
} from "../src/domains/catalog/catalog.repository.js";
import type {
  AppStatsResponse,
  ArtefactsResponse,
  MeResponse,
  ServerApp,
} from "../src/shared/api/types.js";
import { migratedDatabase } from "./support/database.js";

const AT = "2026-12-18T10:00:00.000Z";
const ACCOUNT = "https://one.test#u1";

function artefacts(): ArtefactsResponse {
  return {
    channels: [
      {
        id: "c-prod",
        name: "production",
        app_id: "app1",
        environment: "prod",
        kind: "release",
        paused: false,
        current_native_id: "n2",
        current_bundle_id: "b1",
      },
      { id: "c-dev", name: "dev", app_id: "app1", environment: "dev", paused: true },
    ],
    natives: [
      {
        id: "n1",
        app_id: "app1",
        platform: "android",
        version_name: "1.0.0",
        version_code: 10,
        flavour: "prod",
        size_bytes: 1000,
        checksum: "aa",
        signed: true,
        required: false,
        release_notes: null,
        created_at: "2026-12-01T00:00:00.000Z",
        signing_cert_sha256: null,
        min_sdk: 24,
        channels: [],
      },
      {
        id: "n2",
        app_id: "app1",
        platform: "android",
        version_name: "1.1.0",
        version_code: 11,
        flavour: "prod",
        size_bytes: 2000,
        sha256: "bb",
        signed: true,
        required: true,
        release_notes: "fixes",
        created_at: "2026-12-10T00:00:00.000Z",
        signing_cert_sha256: "cc",
        min_sdk: 24,
        channels: ["production"],
      },
      {
        id: "n-ios",
        app_id: "app1",
        platform: "ios",
        version_name: "1.1.0",
        version_code: 11,
        flavour: "prod",
        size_bytes: 1,
        required: false,
        release_notes: null,
        created_at: "2026-12-10T00:00:00.000Z",
        signing_cert_sha256: null,
        min_sdk: null,
      },
    ],
    bundles: [
      {
        id: "b1",
        app_id: "app1",
        platform: "android",
        version_name: "1.1.1",
        flavour: "weird" as never,
        size_bytes: 300,
        required: false,
        release_notes: null,
        created_at: "2026-12-11T00:00:00.000Z",
        min_native_version: 11,
        channels: ["production"],
      },
    ],
  };
}

function stats(): AppStatsResponse {
  return {
    days: 30,
    totals: { checks: 40, installs: 9, failures: 1, devices: 12, active_24h: 5, success_rate: 0.9 },
    daily: [{ day: "2026-12-17", checks: 40, installs: 9, failures: 1, devices: 12 }],
    channels: [
      {
        channel_id: "c-prod",
        devices: 10,
        active_24h: 5,
        on_current: 7,
        installs_24h: 3,
        failures_24h: 1,
      },
    ],
  };
}

async function seeded() {
  const db = await migratedDatabase();
  await upsertAccount(
    db,
    { id: ACCOUNT, endpoint: "https://one.test", userId: "u1", email: "dev@one.test" },
    AT,
  );
  const me: MeResponse = {
    user: { id: "u1", email: "dev@one.test", full_name: "Dev" },
    organizations: [{ id: "o1", name: "One", slug: "one", role: "member" }],
    apps: [],
  };
  const apps: ServerApp[] = [
    {
      id: "app1",
      name: "App",
      app_id: "com.test.app",
      platform: "android",
      organization_id: "o1",
      role: "developer",
      prod_role: "admin",
    },
    {
      id: "app2",
      name: "Other",
      app_id: "com.test.other",
      platform: "android",
      organization_id: "o1",
      role: "developer",
      prod_role: "admin",
    },
  ];
  await saveSnapshot(db, ACCOUNT, toSnapshot(ACCOUNT, me, apps), AT);
  return db;
}

describe("toCatalog", () => {
  test("keeps Android artefacts only, joins health onto channels and normalises flavours", () => {
    const catalog = toCatalog(ACCOUNT, "app1", artefacts(), stats(), AT);
    expect(catalog.natives.map((row) => row.id)).toEqual(["n1", "n2"]);
    expect(catalog.natives[0]?.sha256).toBe("aa");
    expect(catalog.bundles[0]?.flavour).toBeNull();
    const prod = catalog.channels.find((row) => row.id === "c-prod");
    expect(prod).toMatchObject({
      devices: 10,
      on_current: 7,
      failures_24h: 1,
      paused: 0,
      kind: "release",
    });
    expect(catalog.channels.find((row) => row.id === "c-dev")).toMatchObject({
      devices: 0,
      paused: 1,
    });
    expect(catalog.stats).toMatchObject({ checks: 40, success_rate: 0.9 });
  });

  test("servingChannels never throws on a malformed column", () => {
    expect(servingChannels('["a",1,"b"]')).toEqual(["a", "b"]);
    expect(servingChannels("not json")).toEqual([]);
    expect(servingChannels("{}")).toEqual([]);
  });
});

describe("catalog repository", () => {
  test("saveCatalog replaces one app and leaves the others", async () => {
    const db = await seeded();
    await saveCatalog(db, ACCOUNT, "app1", toCatalog(ACCOUNT, "app1", artefacts(), stats(), AT));
    await saveCatalog(
      db,
      ACCOUNT,
      "app2",
      toCatalog(
        ACCOUNT,
        "app2",
        { channels: [], natives: [], bundles: [] },
        { ...stats(), channels: [] },
        AT,
      ),
    );
    await saveCatalog(db, ACCOUNT, "app1", toCatalog(ACCOUNT, "app1", artefacts(), stats(), AT));

    expect((await listChannels(db, ACCOUNT, "app1")).map((row) => row.name)).toEqual([
      "dev",
      "production",
    ]);
    expect((await listNatives(db, ACCOUNT, "app1")).map((row) => row.id)).toEqual(["n2", "n1"]);
    expect(await listBundles(db, ACCOUNT, "app1")).toHaveLength(1);
    expect(await findStats(db, ACCOUNT, "app2")).toMatchObject({ checks: 40 });
  });

  test("each channel is read with the builds it serves, null where the phone has none", async () => {
    const db = await seeded();
    const answer = artefacts();
    answer.channels.push({
      id: "c-ios",
      name: "ios",
      app_id: "app1",
      environment: "prod",
      android_enabled: false,
      current_native_id: "n-ios",
    });
    await saveCatalog(db, ACCOUNT, "app1", toCatalog(ACCOUNT, "app1", answer, stats(), AT));
    const served = await listServedChannels(db, ACCOUNT, "app1");
    expect(
      served.map((row) => [
        row.channel.name,
        row.channel.android_enabled,
        row.native?.id ?? null,
        row.bundle?.id ?? null,
      ]),
    ).toEqual([
      ["dev", 1, null, null],
      ["ios", 0, null, null],
      ["production", 1, "n2", "b1"],
    ]);
    expect(await listServedChannels(db, ACCOUNT, "app2")).toEqual([]);
  });

  test("applyChannelPointers moves one channel without a sync", async () => {
    const db = await seeded();
    await saveCatalog(db, ACCOUNT, "app1", toCatalog(ACCOUNT, "app1", artefacts(), stats(), AT));
    await applyChannelPointers(db, ACCOUNT, {
      id: "c-prod",
      paused: 1,
      current_native_id: "n1",
      current_bundle_id: null,
      updated_at: AT,
    });
    expect(await findChannel(db, ACCOUNT, "c-prod")).toMatchObject({
      paused: 1,
      current_native_id: "n1",
      current_bundle_id: null,
      devices: 10,
    });
  });

  test("channel history is replaced per channel and read newest first", async () => {
    const db = await seeded();
    const rows = [
      {
        id: 1,
        action: "point_native",
        from_version: null,
        to_version: "1.0.0",
        to_id: "n1",
        reason: null,
        actor_email: "a@one.test",
        created_at: AT,
      },
      {
        id: 2,
        action: "point_native",
        from_version: "1.0.0",
        to_version: "1.1.0",
        to_id: "n2",
        reason: "fix",
        actor_email: null,
        created_at: AT,
      },
    ];
    await saveChannelEvents(db, ACCOUNT, "c-prod", toChannelEvents(ACCOUNT, "c-prod", rows));
    await saveChannelEvents(db, ACCOUNT, "c-prod", toChannelEvents(ACCOUNT, "c-prod", rows));
    expect((await listChannelEvents(db, ACCOUNT, "c-prod")).map((row) => row.id)).toEqual([2, 1]);
  });

  test("a snapshot that drops an app drops its catalogue, and deleting the account drops everything", async () => {
    const db = await seeded();
    await saveCatalog(db, ACCOUNT, "app1", toCatalog(ACCOUNT, "app1", artefacts(), stats(), AT));
    await saveChannelEvents(
      db,
      ACCOUNT,
      "c-prod",
      toChannelEvents(ACCOUNT, "c-prod", [
        {
          id: 1,
          action: "pause",
          from_version: null,
          to_version: null,
          to_id: null,
          reason: null,
          actor_email: null,
          created_at: AT,
        },
      ]),
    );

    const me: MeResponse = {
      user: { id: "u1", email: "dev@one.test", full_name: "Dev" },
      organizations: [{ id: "o1", name: "One", slug: "one", role: "member" }],
      apps: [],
    };
    await saveSnapshot(db, ACCOUNT, toSnapshot(ACCOUNT, me, []), AT);
    expect(await listChannels(db, ACCOUNT, "app1")).toEqual([]);
    expect(await findStats(db, ACCOUNT, "app1")).toBeNull();

    await deleteAccount(db, ACCOUNT);
    expect(await listChannelEvents(db, ACCOUNT, "c-prod")).toEqual([]);
  });
});
