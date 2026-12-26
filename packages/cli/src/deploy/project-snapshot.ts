import fs from "node:fs";
import path from "node:path";
import { filesDeployWrites, launcherArt, type ProjectPaths } from "./deploy-writes.js";

export interface FileSnapshot {
  file: string;
  /** null when the file did not exist, so restoring means deleting it. */
  content: Buffer | null;
}

export interface ProjectSnapshot {
  project: ProjectPaths;
  files: FileSnapshot[];
}

/**
 * Remembers every file of the project a deploy may rewrite, so one that publishes nothing can put
 * them back. Taken before anything is written.
 *
 * A deploy writes the version into `package.json` and the native project, and native builds redraw
 * the launcher icons. Left behind by a deploy that failed, those files claimed a release that was
 * never published: one app went from 5.0.0 to 8.0.0 across three failed attempts. A dry run never
 * publishes, so it always puts them back.
 *
 * Once a release is uploaded its files have to stay: the version on disk is the one the server
 * holds, and rewinding it would publish the same version again.
 */
export function snapshotProject(project: ProjectPaths): ProjectSnapshot {
  const files = new Set([...filesDeployWrites(project), ...launcherArt(project)]);
  return {
    project,
    files: [...files].map((file) => ({
      file,
      content: fs.existsSync(file) ? fs.readFileSync(file) : null,
    })),
  };
}

/**
 * Puts back whatever changed, and names each file that was. A file that was not modified is left
 * alone rather than rewritten, so it keeps its time of modification.
 */
export function restoreProject(snapshot: ProjectSnapshot): string[] {
  const known = new Set(snapshot.files.map(({ file }) => file));
  const drawn = launcherArt(snapshot.project)
    .filter((file) => !known.has(file))
    .map((file): FileSnapshot => ({ file, content: null }));
  return [...snapshot.files, ...drawn]
    .filter(putBack)
    .map(({ file }) => path.relative(snapshot.project.appDir, file).replaceAll("\\", "/"));
}

function putBack({ file, content }: FileSnapshot): boolean {
  const exists = fs.existsSync(file);
  if (content === null) {
    if (exists) fs.rmSync(file);
    return exists;
  }
  if (exists && fs.readFileSync(file).equals(content)) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return true;
}

const NAMED = 3;

/** What was put back, for one line of output: a redrawn set of icons is dozens of files. */
export function describeRestored(files: string[]): string {
  if (files.length === 1) return `${files[0]} was restored`;
  const named = files.length <= NAMED + 1 ? files.slice(0, -1) : files.slice(0, NAMED);
  const rest = files.length <= NAMED + 1 ? files.at(-1) : `${files.length - NAMED} other files`;
  return `${named.join(", ")} and ${rest} were restored`;
}
