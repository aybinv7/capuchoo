import { describe, expect, test } from "vite-plus/test";
import { toSnapshot } from "../src/domains/accounts/accounts.mappers.js";
import {
  deleteAccount,
  findApp,
  findAppsByBundle,
  listAccounts,
  listApps,
  listOrganizations,
  markNeedsSignIn,
  saveSnapshot,
  upsertAccount,
} from "../src/domains/accounts/accounts.repository.js";
import type { MeResponse, ServerApp } from "../src/shared/api/types.js";
import { migratedDatabase } from "./support/database.js";

const AT = "2026-12-18T10:00:00.000Z";
const A = "https://one.test#u1";
const B = "https://two.test#u1";

function me(orgs: Array<[string, string]>): MeResponse {
  return {
    user: { id: "u1", email: "dev@one.test", full_name: "Dev", role: undefined },
    organizations: orgs.map(([id, name]) => ({ id, name, slug: id, role: "member" })),
    apps: [],
  };
}

function app(id: string, organization: string, role?: ServerApp["role"]): ServerApp {
  return {
    id,
    name: id.toUpperCase(),
    app_id: `com.test.${id}`,
    platform: "android",
    organization_id: organization,
    role,
    prod_role: "developer",
    counts: { channels: 3, devices: 9, bundles: 4, natives: 2 },
  };
}

async function seeded() {
  const db = await migratedDatabase();
  for (const [id, endpoint] of [
    [A, "https://one.test"],
    [B, "https://two.test"],
  ] as const)
    await upsertAccount(db, { id, endpoint, userId: "u1", email: "dev@one.test" }, AT);
  return db;
}

describe("toSnapshot", () => {
  test("drops apps the server lists without a role, and keeps counts and prod role", () => {
    const snapshot = toSnapshot(A, me([["o1", "Org"]]), [app("a", "o1", "tester"), app("b", "o1")]);
    expect(snapshot.apps.map((row) => row.id)).toEqual(["a"]);
    expect(snapshot.apps[0]).toMatchObject({
      account_id: A,
      bundle_id: "com.test.a",
      role: "tester",
      prod_role: "developer",
      channel_count: 3,
      native_count: 2,
    });
  });

  test("an unknown prod role falls back to admin, the strictest", () => {
    const row = toSnapshot(A, me([]), [{ ...app("a", "o1", "admin"), prod_role: undefined }]);
    expect(row.apps[0]?.prod_role).toBe("admin");
  });
});

describe("one build for every channel", () => {
  test("the first shared number is kept, and an older server that sends none reads as off", async () => {
    const db = await seeded();
    const on = { ...app("on", "o1", "admin"), shared_builds_from: 200 };
    const off = { ...app("off", "o1", "admin"), shared_builds_from: null };
    const snapshot = toSnapshot(A, me([["o1", "Org"]]), [on, off, app("old", "o1", "admin")]);
    await saveSnapshot(db, A, snapshot, AT);
    expect((await findApp(db, A, "on"))?.shared_builds_from).toBe(200);
    expect((await findApp(db, A, "off"))?.shared_builds_from).toBeNull();
    expect((await findApp(db, A, "old"))?.shared_builds_from).toBeNull();
  });
});

describe("accounts repository", () => {
  test("signing in twice keeps one account row", async () => {
    const db = await seeded();
    await upsertAccount(
      db,
      { id: A, endpoint: "https://one.test", userId: "u1", email: "new@one.test" },
      AT,
    );
    const rows = await listAccounts(db);
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === A)?.email).toBe("new@one.test");
  });

  test("a snapshot replaces only its own account's organizations and apps", async () => {
    const db = await seeded();
    await saveSnapshot(db, A, toSnapshot(A, me([["o1", "One"]]), [app("a", "o1", "admin")]), AT);
    await saveSnapshot(db, B, toSnapshot(B, me([["o2", "Two"]]), [app("b", "o2", "viewer")]), AT);
    await saveSnapshot(db, A, toSnapshot(A, me([["o3", "Three"]]), [app("c", "o3", "tester")]), AT);

    expect((await listOrganizations(db)).map((row) => [row.account_id, row.id])).toEqual([
      [A, "o3"],
      [B, "o2"],
    ]);
    expect(await listApps(db, A, "o1")).toEqual([]);
    expect((await listApps(db, A, "o3")).map((row) => row.id)).toEqual(["c"]);
    expect((await findApp(db, B, "b"))?.role).toBe("viewer");
  });

  test("the same app id on two servers stays two rows", async () => {
    const db = await seeded();
    await saveSnapshot(db, A, toSnapshot(A, me([["o", "O"]]), [app("same", "o", "admin")]), AT);
    await saveSnapshot(db, B, toSnapshot(B, me([["o", "O"]]), [app("same", "o", "viewer")]), AT);
    expect((await findApp(db, A, "same"))?.role).toBe("admin");
    expect((await findApp(db, B, "same"))?.role).toBe("viewer");
  });

  test("a successful sync clears the sign-in flag a refused token set", async () => {
    const db = await seeded();
    await markNeedsSignIn(db, A);
    expect((await listAccounts(db)).find((row) => row.id === A)?.needs_sign_in).toBe(1);
    await saveSnapshot(db, A, toSnapshot(A, me([]), []), AT);
    const row = (await listAccounts(db)).find((entry) => entry.id === A);
    expect(row).toMatchObject({ needs_sign_in: 0, synced_at: AT, full_name: "Dev" });
  });

  test("signing out of one server removes its rows and nothing else", async () => {
    const db = await seeded();
    await saveSnapshot(db, A, toSnapshot(A, me([["o1", "One"]]), [app("a", "o1", "admin")]), AT);
    await saveSnapshot(db, B, toSnapshot(B, me([["o2", "Two"]]), [app("b", "o2", "admin")]), AT);
    await deleteAccount(db, A);

    expect((await listAccounts(db)).map((row) => row.id)).toEqual([B]);
    expect((await listOrganizations(db)).map((row) => row.account_id)).toEqual([B]);
    expect(await findApp(db, A, "a")).toBeNull();
    expect(await findApp(db, B, "b")).not.toBeNull();
  });

  test("an app is found by its bundle identifier on every server, the preferred one first", async () => {
    const db = await seeded();
    await saveSnapshot(db, A, toSnapshot(A, me([["o1", "Org"]]), [app("cap", "o1", "admin")]), AT);
    await saveSnapshot(db, B, toSnapshot(B, me([["o2", "Org"]]), [app("cap", "o2", "viewer")]), AT);

    const preferB = await findAppsByBundle(db, "com.test.cap", B);
    expect(preferB.map((row) => row.account_id)).toEqual([B, A]);
    expect(await findAppsByBundle(db, "com.test.other", A)).toEqual([]);
  });
});
