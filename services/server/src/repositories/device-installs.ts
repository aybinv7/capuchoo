import type { Db } from "../db/database";
import type { Device } from "../db/schema";

/** The install a check came from: its own id, and the key it shares with earlier installs. */
export interface InstallIdentity {
  appId: string;
  deviceId: string;
  stableKey: string | undefined;
}

/** The rows one phone can have: `current` for this install, `previous` for one before a reinstall. */
export interface KnownInstalls {
  current: Device | undefined;
  previous: Device | undefined;
  /** The key belongs to another row that must not be merged, so it cannot be stored on this one. */
  keyTaken: boolean;
}

export const NO_INSTALLS: KnownInstalls = {
  current: undefined,
  previous: undefined,
  keyTaken: false,
};

/** Splits the rows matched by either id. A row already claimed by another phone is never merged. */
export function installsOf(rows: readonly Device[], identity: InstallIdentity): KnownInstalls {
  const current = rows.find((row) => row.device_id === identity.deviceId);
  const keyed = identity.stableKey
    ? rows.find((row) => row.stable_key === identity.stableKey)
    : undefined;
  const earlier = keyed && keyed.id !== current?.id ? keyed : undefined;
  const keyTaken = !!earlier && !!current?.stable_key;
  return { current, previous: keyTaken ? undefined : earlier, keyTaken };
}

/**
 * Where the phone was sent. An assignment made in the dashboard is about the phone and outlives a
 * reinstall, and so does the channel the phone follows. The channel a device chose for itself does
 * not: that choice lives in the app's own storage, which the reinstall wiped, and the app would show
 * one channel and be served another.
 */
export function channelsOf({ current, previous }: KnownInstalls) {
  return {
    assigned_channel_id: current?.assigned_channel_id ?? previous?.assigned_channel_id ?? null,
    self_channel_id: current?.self_channel_id ?? null,
    followed_channel_id: current?.followed_channel_id ?? previous?.followed_channel_id ?? null,
  };
}

function selectInstalls(db: Db, identity: InstallIdentity) {
  return db
    .selectFrom("devices")
    .selectAll()
    .where("app_id", "=", identity.appId)
    .where((eb) =>
      identity.stableKey
        ? eb.or([
            eb("device_id", "=", identity.deviceId),
            eb("stable_key", "=", identity.stableKey),
          ])
        : eb("device_id", "=", identity.deviceId),
    );
}

/** One query for both ways a device can be known. */
export async function findInstalls(db: Db, identity: InstallIdentity): Promise<KnownInstalls> {
  return installsOf(await selectInstalls(db, identity).execute(), identity);
}

/** A recording rule set on the new row is the newer decision, so it replaces the old row's. */
async function moveRecordingRule(trx: Db, from: string, to: string) {
  const rule = await trx
    .selectFrom("recording_rules")
    .select("id")
    .where("device_uuid", "=", from)
    .executeTakeFirst();
  if (!rule) return;
  await trx.deleteFrom("recording_rules").where("device_uuid", "=", to).execute();
  await trx
    .updateTable("recording_rules")
    .set({ device_uuid: to })
    .where("id", "=", rule.id)
    .execute();
}

async function moveRecorderHealth(trx: Db, identity: InstallIdentity, previous: Device) {
  const reported = await trx
    .selectFrom("recorder_health")
    .select("device_id")
    .where("app_id", "=", identity.appId)
    .where("device_id", "=", identity.deviceId)
    .executeTakeFirst();
  if (reported)
    await trx
      .deleteFrom("recorder_health")
      .where("app_id", "=", identity.appId)
      .where("device_id", "=", previous.device_id)
      .execute();
  await trx
    .updateTable("recorder_health")
    .set({ device_id: identity.deviceId, device_uuid: previous.id })
    .where("app_id", "=", identity.appId)
    .where("device_id", "in", [previous.device_id, identity.deviceId])
    .execute();
}

/** Sessions keep the text id too, which the statistics count distinct devices by. */
async function moveSessions(trx: Db, rows: readonly string[], to: string, deviceId: string) {
  await trx
    .updateTable("recording_issue_sessions")
    .set({ device_id: deviceId })
    .where("session_id", "in", (eb) =>
      eb.selectFrom("recording_sessions").select("id").where("device_uuid", "in", rows),
    )
    .execute();
  await trx
    .updateTable("recording_sessions")
    .set({ device_uuid: to, device_id: deviceId })
    .where("device_uuid", "in", rows)
    .execute();
}

/**
 * Hands the row of a reinstalled phone to its new install, so the phone stays one device with its
 * history, its assigned channel and its recording rule. A row the new install already created -
 * the OTA plugin can check before the app does - is folded in and removed.
 */
export async function adoptInstall(db: Db, identity: InstallIdentity, now: Date): Promise<void> {
  await db.transaction().execute(async (trx) => {
    const rows = await selectInstalls(trx, identity).orderBy("id").forUpdate().execute();
    const installs = installsOf(rows, identity);
    const { current, previous } = installs;
    if (!previous) return;

    if (current) {
      await trx
        .updateTable("device_events")
        .set({ device_uuid: previous.id })
        .where("device_uuid", "=", current.id)
        .execute();
      await moveRecordingRule(trx, current.id, previous.id);
    }
    await moveSessions(
      trx,
      current ? [previous.id, current.id] : [previous.id],
      previous.id,
      identity.deviceId,
    );
    await moveRecorderHealth(trx, identity, previous);
    if (current) await trx.deleteFrom("devices").where("id", "=", current.id).execute();

    const attributes = current?.attributes ?? previous.attributes;
    await trx
      .updateTable("devices")
      .set({
        device_id: identity.deviceId,
        version_name: current?.version_name ?? null,
        ...channelsOf(installs),
        custom_id: current?.custom_id ?? previous.custom_id,
        attributes: attributes ? JSON.stringify(attributes) : null,
        updated_at: now,
      })
      .where("id", "=", previous.id)
      .execute();
  });
}
