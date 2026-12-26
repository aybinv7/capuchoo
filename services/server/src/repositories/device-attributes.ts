import { sql, type RawBuilder } from "kysely";

export type StoredAttributes = Record<string, unknown>;

/**
 * SQL for the attributes an app has on a device now, such as who is signed in on it; null when the
 * device is unknown or was removed. The argument is a constant SQL expression naming the device's
 * uuid, and the lookup is one primary key probe.
 */
export function attributesOfDevice(deviceUuid: string): RawBuilder<StoredAttributes | null> {
  return sql<StoredAttributes | null>`(
    SELECT holder.attributes FROM devices AS holder WHERE holder.id = ${sql.raw(deviceUuid)}
  )`;
}
