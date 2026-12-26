import type { Db } from "../db/database";
import type { App } from "../db/schema";
import { conflict, notFound } from "../lib/errors";
import {
  flavouredIdentifiers,
  highestBuildNumber,
  lockApp,
  setSharedBuildsFrom,
} from "../repositories/shared-builds";

/**
 * The number an app's shared builds would be counted from, or null with the setting off. Refused
 * while a flavour has its own application id: a phone holds those as separate apps, and a build of
 * one never installs over the other.
 */
export async function planSharedBuilds(db: Db, app: App, on: boolean): Promise<number | null> {
  if (on === (app.shared_builds_from !== null)) return app.shared_builds_from;
  if (!on) return null;
  const separate = await flavouredIdentifiers(db, app.id);
  if (separate.length > 0) {
    throw conflict(
      `${separate.join(", ")} ${separate.length === 1 ? "belongs" : "belong"} to one flavour. A phone holds each application id as a separate app, so a build cannot move between them.`,
      "separate_apps",
    );
  }
  return (await highestBuildNumber(db, app.id)) + 1;
}

/**
 * Turns "one build for every channel" on or off. On, the app's builds are counted together from
 * the first number above every build it has, so nothing already published is renumbered or clashes.
 * Off, what a channel already serves stays served.
 */
export async function setSharedBuilds(db: Db, appId: string, on: boolean): Promise<App> {
  return db.transaction().execute(async (trx) => {
    const app = await lockApp(trx, appId);
    if (!app) throw notFound("App");
    const from = await planSharedBuilds(trx, app, on);
    return from === app.shared_builds_from ? app : setSharedBuildsFrom(trx, appId, from);
  });
}

/** Refuses an application id for one flavour while the app's channels share their builds. */
export function requireSeparateBuilds(app: App, bundleId: string): void {
  if (app.shared_builds_from === null) return;
  throw conflict(
    `This app builds once for every channel, and ${bundleId} would make one flavour a separate app. Turn that setting off first, or register the identifier for all flavours.`,
    "shared_builds",
  );
}
