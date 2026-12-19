import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { APP_ICON_EXTENSIONS, inspectAppIcon, type AppIconSource } from "@capuchoo/core";
import type { App } from "../db/schema";
import type { Deps } from "../http/context";
import type { MeasuredStream } from "../http/multipart";
import { HttpError, badRequest } from "../lib/errors";
import { setAppIcon, setAppIconSource } from "../repositories/app-icons";

export interface IconUpload {
  app: App;
  changed: boolean;
  width: number;
  height: number;
  bytes: number;
}

async function collect(body: MeasuredStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of body.stream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

function refusal(problem: string, message: string): HttpError {
  return problem === "too_large"
    ? new HttpError(413, message, "icon_too_large")
    : badRequest(message, `icon_${problem}`);
}

function forgetBlob(deps: Deps, key: string | null): void {
  if (!key) return;
  deps.tasks.run("app icon replace", () => deps.storage.delete(key));
}

/**
 * Validates and stores an icon, then points the app at it. The body is capped by the caller's
 * meter, so buffering it to read the header is bounded. Uploading the bytes the app already has is
 * a no-op that only records the new source.
 */
export async function storeAppIcon(
  deps: Deps,
  app: App,
  body: MeasuredStream,
  source: AppIconSource,
): Promise<IconUpload> {
  const bytes = await collect(body);
  const inspection = inspectAppIcon(bytes);
  if (!inspection.ok) throw refusal(inspection.problem, inspection.message);
  const { icon } = inspection;
  const { sha256 } = body.digest();
  const measured = { width: icon.width, height: icon.height, bytes: icon.bytes };

  if (app.icon_sha256 === sha256) {
    const current =
      app.icon_source === source ? app : await setAppIconSource(deps.db, app.id, source);
    return { app: current, changed: false, ...measured };
  }

  const key = `app-icons/${app.id}/${randomUUID()}.${APP_ICON_EXTENSIONS[icon.format]}`;
  await deps.storage.put(key, Readable.from(bytes), icon.contentType);
  try {
    const change = await setAppIcon(deps.db, app.id, {
      stored: { storageKey: key, sha256, contentType: icon.contentType, source },
    });
    forgetBlob(deps, change.orphanedKey);
    return { app: change.app, changed: true, ...measured };
  } catch (error) {
    await deps.storage.delete(key).catch(() => undefined);
    throw error;
  }
}

/** Points the app at an external URL, or at nothing, and lets go of any uploaded icon. */
export async function replaceAppIconWithUrl(
  deps: Deps,
  appId: string,
  externalUrl: string | null,
): Promise<App> {
  const change = await setAppIcon(deps.db, appId, { externalUrl });
  forgetBlob(deps, change.orphanedKey);
  return change.app;
}

/** An admin-set external icon URL: http(s) only, so a client never loads a `javascript:` or `data:` URL. */
export function parseExternalIconUrl(value: unknown): string | null {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 2000)
    throw badRequest("icon_url must be an http(s) URL or null", "bad_icon_url");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw badRequest("icon_url must be an http(s) URL or null", "bad_icon_url");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw badRequest("icon_url must be an http(s) URL or null", "bad_icon_url");
  return url.toString();
}
