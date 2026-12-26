import { describe, expect, test } from "vite-plus/test";
import { upsertAccount } from "../src/domains/accounts/accounts.repository.js";
import { parseBuildDetail, toBuild, toBuildDetail } from "../src/domains/builds/builds.mappers.js";
import {
  findBuild,
  listBuilds,
  saveBuild,
  saveBuilds,
} from "../src/domains/builds/builds.repository.js";
import type { ServerBuild } from "../src/shared/api/builds.types.js";
import { migratedDatabase } from "./support/database.js";

const AT = "2026-12-19T10:00:00.000Z";
const ACCOUNT = "https://one.test#u1";
const APP = "app1";

const build = (id: string, created: string, extra: Partial<ServerBuild> = {}): ServerBuild => ({
  id,
  app_id: APP,
  kind: "pipeline",
  status: "running",
  source: "gitlab",
  title: "feat: things",
  trigger: "push",
  workflow: null,
  version_name: null,
  version_code: null,
  flavour: null,
  commit_sha: "abcdef1234",
  ref: "main",
  pipeline_url: null,
  actor_email: null,
  bundle_id: null,
  native_id: null,
  error: null,
  channel_name: null,
  child_count: 2,
  target_channel_names: ["staging", "production"],
  started_at: created,
  finished_at: null,
  created_at: created,
  ...extra,
});

async function seeded() {
  const db = await migratedDatabase();
  await upsertAccount(
    db,
    { id: ACCOUNT, endpoint: "https://one.test", userId: "u1", email: "a@one.test" },
    AT,
  );
  return db;
}

describe("builds repository", () => {
  test("a sync lists the newest first and keeps a detail only while the status holds", async () => {
    const db = await seeded();
    await saveBuild(
      db,
      toBuildDetail(ACCOUNT, {
        ...build("b1", "2026-12-18T10:00:00.000Z"),
        jobs: [],
        events: [],
        children: [],
      }),
    );
    await saveBuilds(db, ACCOUNT, APP, [
      toBuild(ACCOUNT, build("b1", "2026-12-18T10:00:00.000Z")),
      toBuild(ACCOUNT, build("b2", AT)),
    ]);

    const rows = await listBuilds(db, ACCOUNT, APP);
    expect(rows.map((row) => row.id)).toEqual(["b2", "b1"]);
    expect(rows[1]?.detail).not.toBeNull();
    expect(JSON.parse(rows[0]!.channels)).toEqual(["staging", "production"]);

    await saveBuilds(db, ACCOUNT, APP, [
      toBuild(ACCOUNT, build("b1", "2026-12-18T10:00:00.000Z", { status: "failed" })),
    ]);
    const moved = await findBuild(db, ACCOUNT, "b1");
    expect(moved?.status).toBe("failed");
    expect(moved?.detail).toBeNull();
  });

  test("a stored detail that does not parse reads as none", () => {
    expect(parseBuildDetail(null)).toBeNull();
    expect(parseBuildDetail("{")).toBeNull();
    expect(parseBuildDetail('{"jobs":3}')).toEqual({
      jobs: [],
      events: [],
      children: [],
      plan: null,
    });
  });
});
