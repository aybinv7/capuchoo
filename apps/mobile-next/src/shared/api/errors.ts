export type ApiFailure =
  | "offline"
  | "timeout"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "server";

/** How a request ended without an answer worth reading: no answer, too late, or a refusal. */
export type ApiErrorKind = "network" | "timeout" | "http";

/** A refusal the server answered with, or a request that never got an answer (`status` 0). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason: string | null = null,
    readonly kind: ApiErrorKind = status === 0 ? "network" : "http",
    readonly retryAfterMs: number | null = null,
    /** The refusal's whole body, for the few whose extra fields a screen acts on. */
    readonly details: Readonly<Record<string, unknown>> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }

  get failure(): ApiFailure {
    if (this.kind === "timeout") return "timeout";
    if (this.status === 0) return "offline";
    if (this.status === 401) return "unauthorized";
    if (this.status === 403) return "forbidden";
    if (this.status === 404 || this.status === 410) return "not_found";
    if (this.status === 409) return "conflict";
    return "server";
  }

  /** The route itself is unknown: a server older than this app. Its own 404s name a reason. */
  get unsupported(): boolean {
    return this.status === 404 && this.reason === null;
  }

  /** Worth asking again: nothing answered, or the server said it was briefly unable to. */
  get transient(): boolean {
    if (this.kind !== "http") return true;
    return (
      this.status === 408 || this.status === 429 || (this.status >= 500 && this.status !== 501)
    );
  }
}

/** `Retry-After` as milliseconds, from either of its two forms: seconds, or an HTTP date. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, at - now);
}
