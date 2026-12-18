/**
 * A server address as people type it - `capuchoo.example.com`, `https://x.dev/`, `https://x.dev/api`
 * - turned into the base the client appends `/api/...` to. Plain http is kept only for a local
 * address, because a token sent in clear over a network anyone can read is a token given away.
 */
export function normalizeEndpoint(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, "");
  if (!trimmed) throw new Error("empty");
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const url = new URL(withScheme);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("scheme");
  if (url.protocol === "http:" && !isLocal(url.hostname)) throw new Error("insecure");
  const path = url.pathname.replace(/\/+$/, "").replace(/\/api$/, "");
  return `${url.protocol}//${url.host}${path}`;
}

function isLocal(host: string): boolean {
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "[::1]" ||
    host.endsWith(".localhost") ||
    host.endsWith(".test") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  );
}

/** The host, for a label: `capuchoo.example.com` rather than the whole URL. */
export function endpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return endpoint;
  }
}
