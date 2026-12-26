import type { Db } from "../db/database";
import { latestSigningCert } from "../repositories/artefacts";
import { latestSharedCert, sharedBuildsFrom } from "../repositories/shared-builds";

/**
 * The build whose certificate the next one must carry. An app that shares its builds has one
 * certificate for all of them: the newest shared build's, or, before the first, the one its
 * production phones already hold.
 */
export async function certificateToKeep(db: Db, appId: string, platform: string, flavour: string) {
  if ((await sharedBuildsFrom(db, appId)) === null)
    return latestSigningCert(db, appId, platform, flavour);
  return (
    (await latestSharedCert(db, appId, platform)) ??
    (await latestSigningCert(db, appId, platform, "prod")) ??
    (await latestSigningCert(db, appId, platform, flavour))
  );
}
