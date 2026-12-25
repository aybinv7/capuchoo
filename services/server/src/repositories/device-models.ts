import { sql, type RawBuilder } from "kysely";
import type { Db } from "../db/database";
import type { DeviceCatalogue } from "../db/schema";
import type { DeviceModelName } from "../services/device-models/marketing-names";

const CHUNK = 1000;

/**
 * SQL for what a model code is sold as ("Redmi Note 14" for `24117RN76G`), null when the catalogue
 * does not name it. Both arguments are SQL expressions; the lookup is one primary key probe.
 */
export function modelNameOf(model: string, manufacturer: string): RawBuilder<string | null> {
  return sql<string | null>`(
    SELECT known.name FROM device_models AS known
    WHERE known.model = ${sql.raw(model)}
      AND known.maker IN ('', lower(coalesce(${sql.raw(manufacturer)}, '')))
    ORDER BY known.maker DESC
    LIMIT 1
  )`;
}

/** The name for a row of `devices`. */
export const deviceModelName = modelNameOf("devices.model", "devices.manufacturer");

export function findCatalogue(db: Db, source: string): Promise<DeviceCatalogue | undefined> {
  return db
    .selectFrom("device_catalogue")
    .selectAll()
    .where("source", "=", source)
    .executeTakeFirst();
}

export async function markCatalogueChecked(db: Db, row: DeviceCatalogue): Promise<void> {
  await db
    .insertInto("device_catalogue")
    .values(row)
    .onConflict((oc) =>
      oc.column("source").doUpdateSet({ etag: row.etag, checked_at: row.checked_at }),
    )
    .execute();
}

/** Swaps every name at once, so a reader sees the old catalogue or the new one, never half. */
export async function replaceDeviceModels(
  db: Db,
  names: readonly DeviceModelName[],
  catalogue: DeviceCatalogue,
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx.deleteFrom("device_models").execute();
    for (let i = 0; i < names.length; i += CHUNK)
      await trx
        .insertInto("device_models")
        .values(names.slice(i, i + CHUNK))
        .onConflict((oc) =>
          oc.columns(["model", "maker"]).doUpdateSet({ name: (eb) => eb.ref("excluded.name") }),
        )
        .execute();
    await markCatalogueChecked(trx, catalogue);
  });
}
