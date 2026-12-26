import type { Db } from "../db/database";

/** One native build number and how many of a channel's phones run it. */
export interface NativeShare {
  platform: string;
  version_code: number;
  devices: number;
}

/** The native builds an app's phones run, by channel, among those seen since `since`. */
export async function nativeMixByChannel(
  db: Db,
  appId: string,
  since: Date,
): Promise<Map<string, NativeShare[]>> {
  const rows = await db
    .selectFrom("devices")
    .select(["channel_id", "platform", "version_code", (eb) => eb.fn.countAll().as("devices")])
    .where("app_id", "=", appId)
    .where("channel_id", "is not", null)
    .where("version_code", "is not", null)
    .where("last_seen_at", ">=", since)
    .groupBy(["channel_id", "platform", "version_code"])
    .orderBy("version_code", "desc")
    .execute();
  const byChannel = new Map<string, NativeShare[]>();
  for (const row of rows) {
    if (row.channel_id === null || row.version_code === null) continue;
    const shares = byChannel.get(row.channel_id) ?? [];
    shares.push({
      platform: row.platform,
      version_code: row.version_code,
      devices: Number(row.devices),
    });
    byChannel.set(row.channel_id, shares);
  }
  return byChannel;
}
