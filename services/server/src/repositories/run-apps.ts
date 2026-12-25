import type { Build } from "../db/schema";
import type { Db } from "../db/database";

/** The apps, among these, that have a CI run on record. */
export async function appsWithRun(
  db: Db,
  appIds: readonly string[],
  source: Build["source"],
  runId: string,
): Promise<Set<string>> {
  const rows = await db
    .selectFrom("builds")
    .select("app_id")
    .where("app_id", "in", [...appIds])
    .where("source", "=", source)
    .where("external_id", "=", runId)
    .execute();
  return new Set(rows.map((row) => row.app_id));
}

/** The apps, among these, that the latest CI run to deploy any of them deployed. */
export async function appsLastDeployedByCi(
  db: Db,
  appIds: readonly string[],
  source: Build["source"],
): Promise<Set<string>> {
  const latest = await db
    .selectFrom("builds as deploy")
    .innerJoin("builds as run", "run.id", "deploy.parent_id")
    .select("run.external_id")
    .where("deploy.app_id", "in", [...appIds])
    .where("run.source", "=", source)
    .where("run.external_id", "is not", null)
    .orderBy("deploy.created_at", "desc")
    .limit(1)
    .executeTakeFirst();
  if (!latest?.external_id) return new Set();
  const rows = await db
    .selectFrom("builds as deploy")
    .innerJoin("builds as run", "run.id", "deploy.parent_id")
    .select("run.app_id")
    .distinct()
    .where("run.app_id", "in", [...appIds])
    .where("run.source", "=", source)
    .where("run.external_id", "=", latest.external_id)
    .execute();
  return new Set(rows.map((row) => row.app_id));
}
