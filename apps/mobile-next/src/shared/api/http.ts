import { Capacitor, CapacitorHttp } from "@capacitor/core";

export type ApiFailure =
  | "offline"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "server";

/** A refusal the server answered with, or a request that never got an answer (`status` 0). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason: string | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }

  get failure(): ApiFailure {
    if (this.status === 0) return "offline";
    if (this.status === 401) return "unauthorized";
    if (this.status === 403) return "forbidden";
    if (this.status === 404 || this.status === 410) return "not_found";
    if (this.status === 409) return "conflict";
    return "server";
  }
}

export interface Credentials {
  endpoint: string;
  token: string | null;
}

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

const TIMEOUT_MS = 20_000;

function messageOf(body: unknown, status: number): { message: string; reason: string | null } {
  if (body && typeof body === "object") {
    const record = body as { error?: unknown; message?: unknown; reason?: unknown };
    const text = typeof record.error === "string" ? record.error : record.message;
    if (typeof text === "string" && text)
      return { message: text, reason: typeof record.reason === "string" ? record.reason : null };
  }
  return { message: `The server answered ${status}`, reason: null };
}

function parseLoose(data: unknown): unknown {
  if (typeof data !== "string" || !/^\s*[[{]/.test(data)) return data;
  try {
    return JSON.parse(data);
  } catch {
    return data;
  }
}

/**
 * The management API sends no CORS headers, so a WebView `fetch` to it is refused. On a device the
 * request goes through Capacitor's native HTTP, which is not subject to CORS; in a browser it goes
 * through the dev server's `/api` proxy, which reaches one server only. The credential is a Bearer
 * header: not ambient like the dashboard's cookie, so the server skips its CSRF check for it.
 */
export async function request<T>(
  credentials: Credentials,
  method: Method,
  path: string,
  body?: unknown,
): Promise<T> {
  return send<T>(credentials, method, path, body === undefined ? null : { kind: "json", body });
}

/** Sends `bytes` as the raw request body - an image upload, where JSON would triple the size. */
export function requestBytes<T>(
  credentials: Credentials,
  method: Method,
  path: string,
  bytes: Uint8Array,
  contentType: string,
): Promise<T> {
  return send<T>(credentials, method, path, { kind: "bytes", bytes, contentType });
}

type Payload =
  | { kind: "json"; body: unknown }
  | { kind: "bytes"; bytes: Uint8Array; contentType: string };

function base64Of(bytes: Uint8Array): string {
  let binary = "";
  const CHUNK = 0x8000;
  for (let index = 0; index < bytes.length; index += CHUNK)
    binary += String.fromCharCode(...bytes.subarray(index, index + CHUNK));
  return btoa(binary);
}

async function send<T>(
  credentials: Credentials,
  method: Method,
  path: string,
  payload: Payload | null,
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (payload)
    headers["Content-Type"] = payload.kind === "json" ? "application/json" : payload.contentType;
  if (credentials.token) headers.Authorization = `Bearer ${credentials.token}`;

  const native = Capacitor.isNativePlatform();
  const url = native ? `${credentials.endpoint}${path}` : path;

  let status: number;
  let data: unknown;
  try {
    if (native) {
      const response = await CapacitorHttp.request({
        url,
        method,
        headers,
        ...(payload?.kind === "json" ? { data: payload.body } : {}),
        ...(payload?.kind === "bytes"
          ? { data: base64Of(payload.bytes), dataType: "file" as const }
          : {}),
        connectTimeout: TIMEOUT_MS,
        readTimeout: TIMEOUT_MS,
      });
      status = response.status;
      data = response.data;
    } else {
      const response = await fetch(url, {
        method,
        headers,
        ...(payload?.kind === "json" ? { body: JSON.stringify(payload.body) } : {}),
        ...(payload?.kind === "bytes" ? { body: payload.bytes.slice().buffer } : {}),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = response.status;
      data = await response.text();
    }
  } catch (error) {
    throw new ApiError(
      `Could not reach ${credentials.endpoint}: ${error instanceof Error ? error.message : String(error)}`,
      0,
    );
  }

  data = parseLoose(data);
  if (status < 200 || status >= 300) {
    const { message, reason } = messageOf(data, status);
    throw new ApiError(message, status, reason);
  }
  return (data === "" ? null : data) as T;
}
