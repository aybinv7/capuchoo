import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { ApiError, type Credentials } from "./http";

const TIMEOUT_MS = 60_000;
const GZIP_MAGIC = [0x1f, 0x8b] as const;

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const raw = atob(value);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * An authenticated binary GET. A recording's segments and assets need the Bearer header, which an
 * `<img>` or a stylesheet in the replay frame cannot send, so the bytes are fetched here and handed
 * to the frame as blob URLs. Natively the plugin answers base64; in a browser `fetch` gives bytes.
 */
export async function requestBytes(
  credentials: Credentials,
  path: string,
  signal?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  const headers: Record<string, string> = {};
  if (credentials.token) headers.Authorization = `Bearer ${credentials.token}`;
  let status: number;
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    if (Capacitor.isNativePlatform()) {
      const response = await CapacitorHttp.request({
        url: `${credentials.endpoint}${path}`,
        method: "GET",
        headers,
        responseType: "blob",
        connectTimeout: TIMEOUT_MS,
        readTimeout: TIMEOUT_MS,
      });
      status = response.status;
      bytes = typeof response.data === "string" ? fromBase64(response.data) : new Uint8Array();
    } else {
      const response = await fetch(path, {
        headers,
        signal: signal ?? AbortSignal.timeout(TIMEOUT_MS),
      });
      status = response.status;
      bytes = new Uint8Array(await response.arrayBuffer());
    }
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(
      `Could not reach ${credentials.endpoint}: ${error instanceof Error ? error.message : String(error)}`,
      0,
    );
  }
  if (signal?.aborted) throw new DOMException("aborted", "AbortError");
  if (status < 200 || status >= 300) throw new ApiError(`The server answered ${status}`, status);
  return bytes;
}

/** Text that may still be gzip: whether the transport inflated `Content-Encoding` varies by engine. */
export async function inflateText(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  if (bytes[0] !== GZIP_MAGIC[0] || bytes[1] !== GZIP_MAGIC[1])
    return new TextDecoder().decode(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}
