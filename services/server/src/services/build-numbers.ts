import type { Db } from "../db/database";
import type { NativeBuild, NewNativeBuild } from "../db/schema";
import { conflict } from "../lib/errors";
import { findNativeByCode, insertNativeBuild } from "../repositories/artefacts";
import { highestSharedNumber, holdSharedBuildsFrom } from "../repositories/shared-builds";

export interface NumberClaim {
  appId: string;
  platform: "android" | "ios";
  flavour: NativeBuild["flavour"];
  versionCode: number;
}

/**
 * Whether a build may take this number, and whether it counts for every flavour. Refuses a number
 * the flavour has used, one counted for all flavours, and, when the app shares its builds, one
 * below where the shared numbers start.
 */
export async function claimBuildNumber(db: Db, claim: NumberClaim): Promise<{ shared: boolean }> {
  const { appId, platform, flavour, versionCode } = claim;
  const sharedFrom = await holdSharedBuildsFrom(db, appId);
  const taken = await findNativeByCode(db, appId, platform, flavour, versionCode);
  const next = async () =>
    Math.max(sharedFrom ?? 1, (await highestSharedNumber(db, appId, platform)) + 1);

  if (taken) {
    const holder = taken.flavour === flavour ? flavour : `${taken.flavour}, and counts for all`;
    throw conflict(
      `Build ${versionCode} is already published for ${holder}.${sharedFrom === null ? "" : ` The next number is ${await next()}.`}`,
      "version_exists",
    );
  }
  if (sharedFrom !== null && versionCode < sharedFrom) {
    throw conflict(
      `This app counts its builds over all channels from ${sharedFrom}, and this one is ${versionCode}. Publish it as ${await next()} or higher; a current CLI picks the number itself.`,
      "below_shared_numbers",
    );
  }
  return { shared: sharedFrom !== null };
}

/** Stores a build under a number checked while the app's numbering is held still. */
export function insertNumberedBuild(
  db: Db,
  row: Omit<NewNativeBuild, "shared_code">,
): Promise<NativeBuild> {
  return db.transaction().execute(async (trx) => {
    const { shared } = await claimBuildNumber(trx, {
      appId: row.app_id,
      platform: row.platform,
      flavour: row.flavour,
      versionCode: row.version_code,
    });
    return insertNativeBuild(trx, { ...row, shared_code: shared });
  });
}
