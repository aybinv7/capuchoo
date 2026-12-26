import fs from "node:fs";
import { openAsBlob } from "node:fs";
import path from "node:path";

/**
 * HTTP for the CLI.
 *
 * Node 22 has `fetch`, `FormData` and `openAsBlob`, which between them cover
 * everything the CLI was using `axios` and `form-data` for. `openAsBlob` in
 * particular reads lazily, so a 60 MB APK is streamed rather than buffered -
 * the previous `fs.createReadStream` plus `maxBodyLength: Infinity` combination
 * worked, but only because the limit was disabled.
 */

/** A request that never came back. Distinguishable so a caller can retry it. */
export class TimeoutError extends Error {
  constructor(url: string, timeoutMs: number) {
    super(`${url} did not respond within ${Math.round(timeoutMs / 1000)}s`);
    this.name = "TimeoutError";
  }
}

/** An upload that did not finish in time. The server may still have stored it. */
export class UploadTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`The upload did not finish within ${Math.round(timeoutMs / 60_000)} minutes`);
    this.name = "UploadTimeoutError";
  }
}

/** fetch's own failure: the connection broke or never opened, so the server gave no answer. */
export function isDroppedConnection(error: unknown): error is Error {
  return (
    error instanceof TypeError && /fetch failed|terminated|socket|network/i.test(error.message)
  );
}

export class HttpError extends Error {
  readonly status: number;
  readonly body: unknown;
  /** Machine-readable refusal code from a `{ error, reason }` body, e.g. `not-on-base`. */
  readonly reason: string | null;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.body = body;
    this.reason = refusalCode(body);
  }
}

const REFUSAL_CODE = /^[a-z][a-z0-9_-]*$/;

function refusalCode(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const reason = (body as Record<string, unknown>).reason;
  return typeof reason === "string" && REFUSAL_CODE.test(reason) ? reason : null;
}

export interface HttpOptions {
  endpoint: string;
  apiKey: string;
  timeoutMs?: number;
  /**
   * Called once, before a retry, when the first attempt timed out.
   *
   * A hook rather than a log line: this module knows nothing about how a command
   * presents itself, and a silent 90-second wait is indistinguishable from a
   * hang.
   */
  onWaking?: (() => void) | undefined;
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** Extracts a useful message from whatever shape the server returned. */
function messageFrom(body: unknown, fallback: string): string {
  if (typeof body === "string" && body.length > 0) return body;
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;

    // `details` carries the reason on this API's 500s, where `error` is a
    // category: {"error":"Upload failed","details":"duplicate key ..."}. Reading
    // only `error` turned every upload problem into the word "Upload failed",
    // which says nothing a caller can act on. Both are reported when both exist.
    const category = ["message", "error"]
      .map((key) => record[key])
      .find((value): value is string => typeof value === "string" && value.length > 0);
    const prose = typeof record.reason === "string" && !REFUSAL_CODE.test(record.reason);
    const reason = ["details", "detail", ...(prose ? ["reason"] : [])]
      .map((key) => record[key])
      .find((value): value is string => typeof value === "string" && value.length > 0);

    if (category && reason) return `${category}: ${reason}`;
    if (category) return category;
    if (reason) return reason;
  }
  return fallback;
}

/**
 * How long to allow a second attempt after a timeout.
 *
 * The backend sleeps when idle. A cold start was measured at 32.2s against a
 * 30s timeout, so the first request of a session failed and the second
 * succeeded - the worst possible shape, because the tool looks broken and then
 * looks fine, and nobody trusts it afterwards. This is generous enough that
 * waking is not a race.
 */
const WAKE_TIMEOUT_MS = 90_000;

/** A body sent as bytes rather than JSON, under its own content type. */
export interface RawBody {
  bytes: Uint8Array<ArrayBuffer>;
  contentType: string;
}

type RequestBody = { body?: unknown; raw?: RawBody };

function encodeBody(options: RequestBody): {
  headers: Record<string, string>;
  body?: string | Uint8Array<ArrayBuffer>;
} {
  if (options.raw)
    return {
      headers: { "Content-Type": options.raw.contentType },
      body: options.raw.bytes,
    };
  if (options.body === undefined) return { headers: {} };
  return {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(options.body),
  };
}

async function attempt<T>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  url: string,
  options: HttpOptions & RequestBody,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const encoded = encodeBody(options);
    const response = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${options.apiKey}`, ...encoded.headers },
      // The key is omitted entirely rather than set to undefined: a GET with a
      // body is invalid, and some runtimes reject it outright.
      ...(encoded.body === undefined ? {} : { body: encoded.body }),
      signal: controller.signal,
    });

    const body = await readBody(response);

    if (!response.ok) {
      throw new HttpError(
        messageFrom(body, `${method} ${url} responded ${response.status}`),
        response.status,
        body,
      );
    }

    return body as T;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new TimeoutError(url, timeoutMs);
    }
    // A DNS or TLS failure surfaces as an opaque "fetch failed"; say which host.
    if (error instanceof TypeError) {
      throw new Error(`Could not reach ${new URL(url).host}: ${error.message}`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One request, with a second chance when the host was merely asleep.
 *
 * Retried for GET only. A timeout says the response never arrived, not that the
 * server did nothing - replaying `POST /api/admin/upload` could publish the same
 * bundle twice, and no amount of convenience is worth that. Every timeout seen
 * in practice was on `GET /api/auth/me`, the first call every command makes.
 *
 * `auth login` had this logic for itself. Down here, every command inherits it.
 */
async function request<T>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  url: string,
  options: HttpOptions & RequestBody,
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 30_000;

  try {
    return await attempt<T>(method, url, options, timeoutMs);
  } catch (error) {
    if (!(error instanceof TimeoutError) || method !== "GET") throw error;

    options.onWaking?.();
    return attempt<T>(method, url, options, WAKE_TIMEOUT_MS);
  }
}

export function get<T>(pathname: string, options: HttpOptions): Promise<T> {
  return request<T>("GET", `${options.endpoint}${pathname}`, options);
}

export function post<T>(pathname: string, body: unknown, options: HttpOptions): Promise<T> {
  return request<T>("POST", `${options.endpoint}${pathname}`, { ...options, body });
}

export function put<T>(pathname: string, body: unknown, options: HttpOptions): Promise<T> {
  return request<T>("PUT", `${options.endpoint}${pathname}`, { ...options, body });
}

export function putBytes<T>(pathname: string, raw: RawBody, options: HttpOptions): Promise<T> {
  return request<T>("PUT", `${options.endpoint}${pathname}`, { ...options, raw });
}

/** A 204 is the success case here, so the caller gets nothing back. */
export async function del(pathname: string, options: HttpOptions): Promise<void> {
  await request<unknown>("DELETE", `${options.endpoint}${pathname}`, options);
}

export interface UploadResult {
  status: number;
  body: unknown;
}

/**
 * Uploads a build artefact as multipart form data.
 *
 * The upload timeout is separate and generous: a release APK on a slow
 * connection legitimately takes minutes, and the 30 second default used for API
 * calls would abort it.
 */
export async function uploadArtifact(
  pathname: string,
  filePath: string,
  fields: Record<string, string>,
  options: HttpOptions & { fileField?: string; timeoutMs?: number; signal?: AbortSignal },
): Promise<UploadResult> {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Nothing to upload: ${filePath} does not exist`);
  }

  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value);
  }

  const blob = await openAsBlob(filePath);
  form.append(options.fileField ?? "bundle", blob, path.basename(filePath));

  const timeoutMs = options.timeoutMs ?? 15 * 60 * 1000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${options.endpoint}${pathname}`, {
      method: "POST",
      // Content-Type is intentionally omitted: fetch sets it along with the
      // multipart boundary, and providing it by hand breaks the boundary.
      headers: { Authorization: `Bearer ${options.apiKey}` },
      body: form,
      signal: options.signal
        ? AbortSignal.any([controller.signal, options.signal])
        : controller.signal,
    });

    const body = await readBody(response);

    if (!response.ok) {
      throw new HttpError(
        messageFrom(body, `Upload rejected with ${response.status}`),
        response.status,
        body,
      );
    }

    return { status: response.status, body };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (options.signal?.aborted) throw options.signal.reason;
    if (error instanceof Error && error.name === "AbortError") {
      throw new UploadTimeoutError(timeoutMs);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
