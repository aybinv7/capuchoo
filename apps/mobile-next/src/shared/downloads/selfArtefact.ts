export const SELF_ARTEFACT_PREFIX = "capuchoo:";

/**
 * Capuchoo's own new version in the download queue. Its file comes from the server Capuchoo is
 * updated from, which nobody here may be signed in to, so it is named by its build number rather
 * than by an artefact of an account's server.
 */
export function selfArtefactId(versionCode: number): string {
  return `${SELF_ARTEFACT_PREFIX}${versionCode}`;
}

export function isSelfArtefact(artefactId: string): boolean {
  return artefactId.startsWith(SELF_ARTEFACT_PREFIX);
}

/**
 * The own versions whose file has no use left: installed already, or replaced by a newer offer.
 * `offered` is null while no version is on offer.
 */
export function staleSelfDownloads<Row extends { version_code: number }>(
  rows: readonly Row[],
  installed: number,
  offered: number | null,
): Row[] {
  return rows.filter(
    (row) => row.version_code <= installed || (offered !== null && row.version_code < offered),
  );
}
