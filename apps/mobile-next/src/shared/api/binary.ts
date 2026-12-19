import { BINARY_TIMEOUT_MS } from "./config";
import { send, type Credentials } from "./transport";

const GZIP_MAGIC = [0x1f, 0x8b] as const;

/**
 * An authenticated binary GET. A recording's segments and assets need the Bearer header, which an
 * `<img>` or a stylesheet in the replay frame cannot send, so the bytes are fetched here and handed
 * to the frame as blob URLs. They may come from the HTTP cache: an asset never changes under its id.
 */
export function download(
  credentials: Credentials,
  path: string,
  signal?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  return send(
    signal ? { ...credentials, signal } : credentials,
    { method: "GET", path, accept: "*/*", timeoutMs: BINARY_TIMEOUT_MS, cache: "default" },
    async (response) => new Uint8Array(await response.arrayBuffer()),
  );
}

/** Text that may still be gzip: a server that stored it compressed may not say so in its headers. */
export async function inflateText(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  if (bytes[0] !== GZIP_MAGIC[0] || bytes[1] !== GZIP_MAGIC[1])
    return new TextDecoder().decode(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}
