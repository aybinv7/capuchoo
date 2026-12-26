import { describe, expect, test } from "vite-plus/test";
import { upsertAccount, deleteAccount } from "../src/domains/accounts/accounts.repository.js";
import {
  findDownload,
  findSelfDownload,
  listDownloads,
  listSelfDownloads,
  markDownload,
  pauseInterrupted,
  queueDownload,
  removeDownload,
} from "../src/domains/downloads/downloads.repository.js";
import { downloadState, relationTo } from "../src/shared/downloads/downloadState.js";
import {
  isSelfArtefact,
  selfArtefactId,
  staleSelfDownloads,
} from "../src/shared/downloads/selfArtefact.js";
import { migratedDatabase } from "./support/database.js";

const AT = "2026-12-18T10:00:00.000Z";
const LATER = "2026-12-18T11:00:00.000Z";
const ACCOUNT = "https://one.test#u1";

const NEW = {
  account_id: ACCOUNT,
  artefact_id: "n1",
  app_id: "app1",
  app_name: "App",
  bundle_id: "com.test.app",
  version_name: "1.1.0",
  version_code: 11,
  flavour: "prod" as const,
  expected_sha256: "aa",
  expected_bytes: 1000,
};

async function seeded() {
  const db = await migratedDatabase();
  await upsertAccount(
    db,
    { id: ACCOUNT, endpoint: "https://one.test", userId: "u1", email: "dev@one.test" },
    AT,
  );
  return db;
}

describe("downloads repository", () => {
  test("queueing twice never resets a finished file, but re-queues a failed one", async () => {
    const db = await seeded();
    await queueDownload(db, NEW, AT);
    await markDownload(
      db,
      ACCOUNT,
      "n1",
      { status: "ready", bytes: 1000, package_name: "com.test.app" },
      AT,
    );
    await queueDownload(db, NEW, LATER);
    expect(await findDownload(db, ACCOUNT, "n1")).toMatchObject({ status: "ready", bytes: 1000 });

    await markDownload(db, ACCOUNT, "n1", { status: "failed", error: "boom" }, AT);
    await queueDownload(db, NEW, LATER);
    expect(await findDownload(db, ACCOUNT, "n1")).toMatchObject({ status: "queued", error: null });
  });

  test("downloads running when the app died come back paused", async () => {
    const db = await seeded();
    await queueDownload(db, NEW, AT);
    await queueDownload(db, { ...NEW, artefact_id: "n2" }, AT);
    await markDownload(db, ACCOUNT, "n2", { status: "ready" }, AT);
    expect(await pauseInterrupted(db, LATER)).toBe(1);
    expect((await listDownloads(db)).map((row) => [row.artefact_id, row.status])).toEqual(
      expect.arrayContaining([
        ["n1", "paused"],
        ["n2", "ready"],
      ]),
    );
  });

  test("Capuchoo's own versions are queued like any other, and stay out of the library", async () => {
    const db = await seeded();
    await queueDownload(db, NEW, AT);
    await queueDownload(db, { ...NEW, artefact_id: selfArtefactId(7), version_code: 7 }, AT);
    expect((await listDownloads(db)).map((row) => row.artefact_id)).toEqual(["n1"]);
    expect((await listSelfDownloads(db)).map((row) => row.version_code)).toEqual([7]);
    expect(await findSelfDownload(db, 7)).toMatchObject({ account_id: ACCOUNT, status: "queued" });
    expect(await findSelfDownload(db, 8)).toBeNull();
    expect(await pauseInterrupted(db, LATER)).toBe(2);
    expect(isSelfArtefact("n1")).toBe(false);
  });

  test("an own version is let go once it is installed or a newer one is offered", () => {
    const rows = [5, 6, 7].map((version_code) => ({ version_code }));
    const codes = (installed: number, offered: number | null) =>
      staleSelfDownloads(rows, installed, offered).map((row) => row.version_code);
    expect(codes(5, null)).toEqual([5]);
    expect(codes(5, 7)).toEqual([5, 6]);
    expect(codes(4, 5)).toEqual([]);
  });

  test("removing a download and deleting the account clear the rows", async () => {
    const db = await seeded();
    await queueDownload(db, NEW, AT);
    await queueDownload(db, { ...NEW, artefact_id: "n2" }, AT);
    await removeDownload(db, ACCOUNT, "n1");
    expect(await findDownload(db, ACCOUNT, "n1")).toBeNull();
    await deleteAccount(db, ACCOUNT);
    expect(await listDownloads(db)).toEqual([]);
  });
});

describe("download state", () => {
  const row = {
    status: "ready" as const,
    bytes: 1000,
    expected_bytes: 1000,
    error: null,
    version_code: 11,
    signing_cert_sha256: "ABC",
  };

  test("relation to what is installed", () => {
    expect(relationTo(row, undefined)).toBe("absent");
    expect(relationTo(row, { packageName: "p", installed: false })).toBe("absent");
    expect(
      relationTo(row, {
        packageName: "p",
        installed: true,
        versionCode: 11,
        signingCertSha256: "abc",
      }),
    ).toBe("this");
    expect(
      relationTo(row, {
        packageName: "p",
        installed: true,
        versionCode: 10,
        signingCertSha256: "abc",
      }),
    ).toBe("older");
    expect(relationTo(row, { packageName: "p", installed: true, versionCode: 12 })).toBe("newer");
    expect(
      relationTo(row, {
        packageName: "p",
        installed: true,
        versionCode: 10,
        signingCertSha256: "def",
      }),
    ).toBe("conflict");
  });

  test("live progress wins over the stored count, and an unknown length has no ratio", () => {
    const running = { ...row, status: "downloading" as const, bytes: 100, expected_bytes: 0 };
    expect(downloadState(running, { bytes: 500, total: 1000 }, undefined)).toEqual({
      kind: "downloading",
      bytes: 500,
      ratio: 0.5,
    });
    expect(downloadState(running, { bytes: 500, total: -1 }, undefined)).toEqual({
      kind: "downloading",
      bytes: 500,
      ratio: null,
    });
    expect(downloadState(null, undefined, undefined)).toEqual({ kind: "none" });
    expect(
      downloadState({ ...row, status: "failed", error: "checksum" }, undefined, undefined),
    ).toMatchObject({ kind: "failed", reason: "checksum" });
  });
});
