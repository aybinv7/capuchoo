import { hmacHex, safeEqual } from "../lib/crypto";

function signedText(key: string, exp: string | number, name: string | undefined): string {
  return `artefact\n${key}\n${exp}${name === undefined ? "" : `\n${name}`}`;
}

/**
 * A time-limited download path for an artefact; the signature binds key, expiry and, when the file
 * is saved under a name of its own, that name.
 */
export function signArtefactPath(
  secret: string,
  key: string,
  expiresAt: number,
  name?: string,
): string {
  const exp = Math.floor(expiresAt / 1000);
  const sig = hmacHex(secret, signedText(key, exp, name));
  const query = name === undefined ? "" : `&name=${encodeURIComponent(name)}`;
  return `/api/artefacts/${key}?exp=${exp}&sig=${sig}${query}`;
}

export type SignatureCheck = "ok" | "expired" | "invalid";

export function verifyArtefactSignature(
  secret: string,
  key: string,
  exp: string | undefined,
  sig: string | undefined,
  now: number,
  name?: string,
): SignatureCheck {
  if (!exp || !sig || !/^\d+$/.test(exp)) return "invalid";
  if (!safeEqual(hmacHex(secret, signedText(key, exp, name)), sig)) return "invalid";
  return Number(exp) * 1000 < now ? "expired" : "ok";
}
