import { describe, expect, test } from "vite-plus/test";
import { deleteAccount, upsertAccount } from "../src/domains/accounts/accounts.repository.js";
import {
  countUnread,
  listInbox,
  markInboxRead,
  parseData,
  saveInbox,
  toInboxRows,
} from "../src/domains/inbox/inbox.repository.js";
import { notificationTarget } from "../src/shared/inbox/notificationTarget.js";
import { migratedDatabase } from "./support/database.js";

const AT = "2026-12-18T10:00:00.000Z";
const ACCOUNT = "https://one.test#u1";
const OTHER = "https://two.test#u2";

function server(id: string, created: string, read: string | null = null) {
  return {
    id,
    app_id: "app1",
    kind: "delivery",
    title: "t",
    body: "b",
    data: { app_id: "app1", channel_id: "c1", version: "1.0.0", nested: { no: 1 } },
    created_at: created,
    read_at: read,
  };
}

async function seeded() {
  const db = await migratedDatabase();
  for (const [id, user] of [
    [ACCOUNT, "u1"],
    [OTHER, "u2"],
  ] as const)
    await upsertAccount(
      db,
      { id, endpoint: id.split("#")[0]!, userId: user, email: `${user}@x.test` },
      AT,
    );
  return db;
}

describe("inbox repository", () => {
  test("a sync replaces one account's inbox and leaves the others", async () => {
    const db = await seeded();
    await saveInbox(db, OTHER, toInboxRows(OTHER, [server("9", AT)]));
    await saveInbox(
      db,
      ACCOUNT,
      toInboxRows(ACCOUNT, [server("1", AT), server("2", "2026-12-18T11:00:00.000Z")]),
    );
    await saveInbox(
      db,
      ACCOUNT,
      toInboxRows(ACCOUNT, [server("2", "2026-12-18T11:00:00.000Z", AT)]),
    );

    expect((await listInbox(db, ACCOUNT)).map((row) => row.id)).toEqual(["2"]);
    expect(await countUnread(db, ACCOUNT)).toBe(0);
    expect(await countUnread(db, OTHER)).toBe(1);
  });

  test("marks read by id or all, only unread rows, only for the account", async () => {
    const db = await seeded();
    await saveInbox(
      db,
      ACCOUNT,
      toInboxRows(ACCOUNT, [server("1", AT), server("2", AT), server("3", AT)]),
    );
    await saveInbox(db, OTHER, toInboxRows(OTHER, [server("1", AT)]));

    await markInboxRead(db, ACCOUNT, ["1"], AT);
    await markInboxRead(db, ACCOUNT, [], AT);
    expect(await countUnread(db, ACCOUNT)).toBe(2);
    await markInboxRead(db, ACCOUNT, "all", AT);
    expect(await countUnread(db, ACCOUNT)).toBe(0);
    expect(await countUnread(db, OTHER)).toBe(1);
  });

  test("signing out takes the inbox with it", async () => {
    const db = await seeded();
    await saveInbox(db, ACCOUNT, toInboxRows(ACCOUNT, [server("1", AT)]));
    await deleteAccount(db, ACCOUNT);
    expect(await listInbox(db, ACCOUNT)).toEqual([]);
  });

  test("keeps only string payload values and survives bad JSON", () => {
    const [row] = toInboxRows(ACCOUNT, [server("1", AT)]);
    expect(parseData(row!.data)).toEqual({ app_id: "app1", channel_id: "c1", version: "1.0.0" });
    expect(parseData("not json")).toEqual({});
    expect(parseData("[1]")).toEqual({});
  });
});

describe("notification target", () => {
  const delivery = { channel_id: "c1", artefact_kind: "native", artefact_id: "n1" };

  test("a channel move opens the channel, or the build without a Channels section", () => {
    expect(notificationTarget("delivery", delivery, { channels: true })).toEqual({
      tab: "channels",
      path: "/channels/c1/",
    });
    expect(notificationTarget("delivery", delivery, { channels: false })).toEqual({
      tab: "builds",
      path: "/builds/native/n1/",
    });
  });

  test("a new bundle opens the bundle; nothing to go on leads nowhere", () => {
    expect(
      notificationTarget("build", { artefact_kind: "ota", artefact_id: "b1" }, { channels: true }),
    ).toEqual({ tab: "builds", path: "/builds/bundle/b1/" });
    expect(notificationTarget("build", {}, { channels: true })).toBeNull();
    expect(notificationTarget("paused", { channel_id: "c1" }, { channels: false })).toBeNull();
    expect(notificationTarget("mystery", delivery, { channels: true })).toBeNull();
  });
});
