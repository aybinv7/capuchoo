import { createHmac, hkdfSync } from "node:crypto";
import { safeEqual } from "../../lib/crypto";

const TOKEN = /^[A-Za-z0-9_-]{44}$/;
const HALF = 22;
const SIGNATURE_BYTES = 16;

function signature(secretKey: string, encodedId: string): string {
  const key = Buffer.from(hkdfSync("sha256", secretKey, "capuchoo", "capuchoo/share-link/v1", 32));
  return createHmac("sha256", key)
    .update(encodedId)
    .digest()
    .subarray(0, SIGNATURE_BYTES)
    .toString("base64url");
}

/**
 * The public half of a share link: its id and a 128-bit signature over it, 44 characters. Nothing
 * secret is stored, so a leaked database opens no link, while someone allowed to share can still be
 * shown the same address again. A guess is refused before the database is asked.
 */
export function shareToken(secretKey: string, linkId: string): string {
  const encodedId = Buffer.from(linkId.replaceAll("-", ""), "hex").toString("base64url");
  return encodedId + signature(secretKey, encodedId);
}

/** The id a token names, or null when this server never issued it. */
export function readShareToken(secretKey: string, token: string): string | null {
  if (!TOKEN.test(token)) return null;
  const encodedId = token.slice(0, HALF);
  if (!safeEqual(token.slice(HALF), signature(secretKey, encodedId))) return null;
  const hex = Buffer.from(encodedId, "base64url").toString("hex");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
