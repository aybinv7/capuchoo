export type DeviceAttributes = Record<string, unknown>;

export interface DeviceOwner {
  name: string | null;
  email: string | null;
}

const NAME_KEYS = [
  "name",
  "fullname",
  "displayname",
  "username",
  "user",
  "login",
  "tester",
  "employee",
  "seller",
  "driver",
  "rep",
] as const;
const EMAIL_KEYS = ["email", "useremail", "emailaddress", "mail"] as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const plain = (key: string) => key.toLowerCase().replace(/[\s._-]/g, "");

function text(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  return String(value).trim() || null;
}

/** The attributes an app set on a phone, from the object the server sent or the JSON kept of it. */
export function parseAttributes(
  attributes: string | DeviceAttributes | null | undefined,
): DeviceAttributes {
  if (typeof attributes !== "string") return attributes ?? {};
  try {
    const parsed: unknown = JSON.parse(attributes);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as DeviceAttributes)
      : {};
  } catch {
    return {};
  }
}

interface Pick {
  key: string;
  value: string;
}

function pick(attributes: DeviceAttributes, wanted: readonly string[]): Pick | null {
  const found = new Map<string, Pick>();
  for (const [key, raw] of Object.entries(attributes)) {
    const value = text(raw);
    if (value && !found.has(plain(key))) found.set(plain(key), { key, value });
  }
  for (const key of wanted) {
    const match = found.get(key);
    if (match) return match;
  }
  return null;
}

/**
 * Who uses a phone, read from what its app attached: apps choose their own keys, so the usual ones
 * are tried from the most telling down, whatever their case or separators. A login that is an email
 * address counts as the email. `rest` is every other attribute that holds something.
 */
export function describeOwner(attributes: string | DeviceAttributes | null | undefined): {
  owner: DeviceOwner;
  rest: [key: string, value: unknown][];
} {
  const all = parseAttributes(attributes);
  const named = pick(all, NAME_KEYS);
  const mailed = pick(all, EMAIL_KEYS);
  const nameIsEmail = named !== null && EMAIL.test(named.value);
  const used = new Set([named?.key, mailed?.key]);
  if (nameIsEmail && mailed && mailed.value !== named.value) used.delete(named.key);
  return {
    owner: {
      name: named && !nameIsEmail ? named.value : null,
      email: mailed?.value ?? (nameIsEmail ? named.value : null),
    },
    rest: Object.entries(all).filter(
      ([key, value]) => !used.has(key) && value !== null && value !== undefined && value !== "",
    ),
  };
}

/** The person in one line: their name, else their email; null when the app attached neither. */
export function ownerLabel(
  attributes: string | DeviceAttributes | null | undefined,
): string | null {
  const { owner } = describeOwner(attributes);
  return owner.name ?? owner.email;
}

/** `Amina B. · Redmi Note 14`, or the phone alone when nobody is known on it. */
export function ownedDeviceLabel(owner: string | null, device: string): string {
  return owner && owner !== device ? `${owner} · ${device}` : device;
}
