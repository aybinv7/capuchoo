import { API_TIMEOUT_MS } from "./config";
import { deadline, type Deadline } from "./deadline";
import { endpointHost } from "./endpoint";
import { ApiError, parseRetryAfter } from "./errors";

/** Who a call is made as and where; `signal` lets the caller abandon it. */
export interface Credentials {
  endpoint: string;
  token: string | null;
  signal?: AbortSignal;
}

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface Outgoing {
  method: Method;
  path: string;
  headers?: Record<string, string>;
  body?: BodyInit;
  accept?: string;
  timeoutMs?: number;
  cache?: RequestCache;
}

function bodyText(body: unknown, status: number): { message: string; reason: string | null } {
  if (body && typeof body === "object") {
    const record = body as { error?: unknown; message?: unknown; reason?: unknown };
    const text = typeof record.error === "string" ? record.error : record.message;
    if (typeof text === "string" && text)
      return { message: text, reason: typeof record.reason === "string" ? record.reason : null };
  }
  return { message: `The server answered ${status}`, reason: null };
}

/** JSON when it is JSON, whatever the content type claims; text otherwise; null when empty. */
export async function readLoose(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205) return null;
  const text = await response.text();
  if (!text) return null;
  if (!/^\s*[[{"]/.test(text)) return text;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function refusal(response: Response): Promise<ApiError> {
  const body = await readLoose(response).catch(() => null);
  const { message, reason } = bodyText(body, response.status);
  const fromBody = (body as { retry_after?: unknown } | null)?.retry_after;
  const retryAfterMs =
    parseRetryAfter(response.headers.get("retry-after")) ??
    (typeof fromBody === "number" ? fromBody * 1000 : null);
  const details =
    body && typeof body === "object" ? (body as Readonly<Record<string, unknown>>) : undefined;
  return new ApiError(message, response.status, reason, "http", retryAfterMs, details);
}

function failure(error: unknown, credentials: Credentials, limit: Deadline): unknown {
  if (limit.expired())
    return new ApiError(
      `${endpointHost(credentials.endpoint)} did not answer in time`,
      0,
      null,
      "timeout",
    );
  if (credentials.signal?.aborted) return error;
  if (error instanceof ApiError) return error;
  if (error instanceof TypeError || error instanceof DOMException)
    return new ApiError(
      `Could not reach ${endpointHost(credentials.endpoint)}: ${error.message}`,
      0,
      null,
      "network",
    );
  return error;
}

/**
 * One call to a Capuchoo server with the WebView's own `fetch`. The token travels as a Bearer
 * header and the call carries no cookies (`credentials: "omit"`): the server's CORS answer allows
 * any origin precisely because nothing ambient is ever sent. JSON answers are never cached by the
 * WebView - SQLite is the cache - while a binary read may use the HTTP cache. A refusal becomes an
 * `ApiError` with the server's message, reason and `Retry-After`; no answer, or none in time,
 * becomes one with status 0; a caller that gave up gets its own abort back untouched.
 */
export async function send<T>(
  credentials: Credentials,
  outgoing: Outgoing,
  read: (response: Response) => Promise<T>,
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: outgoing.accept ?? "application/json",
    ...outgoing.headers,
  };
  if (credentials.token) headers.Authorization = `Bearer ${credentials.token}`;
  const limit = deadline(outgoing.timeoutMs ?? API_TIMEOUT_MS, credentials.signal);
  try {
    const response = await fetch(`${credentials.endpoint}${outgoing.path}`, {
      method: outgoing.method,
      headers,
      body: outgoing.body,
      credentials: "omit",
      cache: outgoing.cache ?? "no-store",
      signal: limit.signal,
    });
    if (!response.ok) throw await refusal(response);
    return await read(response);
  } catch (error) {
    throw failure(error, credentials, limit);
  } finally {
    limit.clear();
  }
}
