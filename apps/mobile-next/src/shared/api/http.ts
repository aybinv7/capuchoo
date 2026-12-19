import { BINARY_TIMEOUT_MS } from "./config";
import { readLoose, send, type Credentials, type Method } from "./transport";

export type { Credentials, Method } from "./transport";

/** A JSON call: `body`, when given, is sent as JSON; the answer is parsed, or null when empty. */
export function request<T>(
  credentials: Credentials,
  method: Method,
  path: string,
  body?: unknown,
): Promise<T> {
  const json = body !== undefined;
  return send(
    credentials,
    {
      method,
      path,
      headers: json ? { "Content-Type": "application/json" } : undefined,
      body: json ? JSON.stringify(body) : undefined,
    },
    readLoose,
  ) as Promise<T>;
}

/** Sends `bytes` as the raw request body - an image upload, which JSON would inflate. */
export function upload<T>(
  credentials: Credentials,
  method: Method,
  path: string,
  bytes: Uint8Array<ArrayBuffer>,
  contentType: string,
): Promise<T> {
  return send(
    credentials,
    {
      method,
      path,
      headers: { "Content-Type": contentType },
      body: bytes,
      timeoutMs: BINARY_TIMEOUT_MS,
    },
    readLoose,
  ) as Promise<T>;
}
