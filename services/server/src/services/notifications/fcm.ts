import { createSign } from "node:crypto";
import type { Logger } from "../../lib/logger";
import type { PushMessage, PushOutcome, PushSender } from "./push";

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const TOKEN_MARGIN_MS = 60_000;

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

/** Parses `FCM_SERVICE_ACCOUNT`: the service account JSON itself, or the same base64-encoded. */
export function parseServiceAccount(raw: string): ServiceAccount {
  const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  const parsed = JSON.parse(text) as Partial<ServiceAccount>;
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key)
    throw new Error("FCM_SERVICE_ACCOUNT needs project_id, client_email and private_key");
  return {
    project_id: parsed.project_id,
    client_email: parsed.client_email,
    private_key: parsed.private_key,
  };
}

/**
 * Firebase Cloud Messaging over the HTTP v1 API, authenticated with a self-signed service-account
 * JWT exchanged for an access token - the flow Google's own SDK runs, without the SDK and its
 * dependency tree. The access token is cached until a minute before it expires, and concurrent
 * sends share one refresh.
 *
 * Text is sent as Android localisation keys with English fallbacks, so the phone shows it in its
 * own language even when the app is not running. A token Firebase reports as unregistered comes
 * back as `unregistered` for the caller to delete; nothing here logs a token or a key.
 */
export function createFcmSender(
  account: ServiceAccount,
  logger: Logger,
  fetcher: typeof globalThis.fetch = globalThis.fetch,
): PushSender {
  let cached: { token: string; expiresAt: number } | null = null;
  let refreshing: Promise<string> | null = null;
  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id)}/messages:send`;

  async function refresh(): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = base64url(
      JSON.stringify({
        iss: account.client_email,
        scope: SCOPE,
        aud: TOKEN_URL,
        iat: now,
        exp: now + 3600,
      }),
    );
    const signer = createSign("RSA-SHA256");
    signer.update(`${header}.${claims}`);
    const assertion = `${header}.${claims}.${base64url(signer.sign(account.private_key))}`;
    const response = await fetcher(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    });
    if (!response.ok) throw new Error(`Google refused the service account (${response.status})`);
    const body = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new Error("Google answered without an access token");
    cached = {
      token: body.access_token,
      expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 - TOKEN_MARGIN_MS,
    };
    return body.access_token;
  }

  async function accessToken(): Promise<string> {
    if (cached && cached.expiresAt > Date.now()) return cached.token;
    refreshing ??= refresh().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  async function send(message: PushMessage): Promise<PushOutcome> {
    let token: string;
    try {
      token = await accessToken();
    } catch (error) {
      logger.warn("push: no access token", {
        error: error instanceof Error ? error.message : "unknown",
      });
      return "failed";
    }
    const response = await fetcher(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        message: {
          token: message.token,
          data: message.data,
          android: {
            priority: "high",
            notification: {
              title: message.text.title,
              body: message.text.body,
              title_loc_key: message.text.titleKey,
              title_loc_args: message.text.titleArgs,
              body_loc_key: message.text.bodyKey,
              body_loc_args: message.text.bodyArgs,
              channel_id: "capuchoo",
              tag: message.tag,
            },
          },
        },
      }),
    });
    if (response.ok) return "sent";
    if (response.status === 401) cached = null;
    const detail = (await response.json().catch(() => null)) as {
      error?: { details?: Array<{ errorCode?: string }> };
    } | null;
    const code = detail?.error?.details?.find((entry) => entry.errorCode)?.errorCode;
    if (response.status === 404 || code === "UNREGISTERED") return "unregistered";
    logger.warn("push: FCM refused a message", { status: response.status, code: code ?? null });
    return "failed";
  }

  return { enabled: true, send };
}
