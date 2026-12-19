/**
 * What an app icon may be, decided once for the server that stores it and the CLI that sends it.
 *
 * Reads only the header bytes each format puts its dimensions in, so it needs no image library and
 * runs the same in Node, a WebView and a browser.
 */

export const APP_ICON_LIMITS = Object.freeze({
  maxBytes: 512 * 1024,
  minSide: 48,
  maxSide: 1024,
});

/** Who set the stored icon. A deploy never replaces one an admin chose in the dashboard. */
export const APP_ICON_SOURCES = ["dashboard", "cli"] as const;
export type AppIconSource = (typeof APP_ICON_SOURCES)[number];

export type AppIconFormat = "png" | "jpeg" | "webp";

export const APP_ICON_CONTENT_TYPES: Readonly<Record<AppIconFormat, string>> = Object.freeze({
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
});

export const APP_ICON_EXTENSIONS: Readonly<Record<AppIconFormat, string>> = Object.freeze({
  png: "png",
  jpeg: "jpg",
  webp: "webp",
});

export interface AppIconInfo {
  format: AppIconFormat;
  contentType: string;
  width: number;
  height: number;
  bytes: number;
}

export type AppIconProblem =
  | "empty"
  | "too_large"
  | "svg"
  | "unsupported"
  | "corrupt"
  | "animated"
  | "not_square"
  | "too_small"
  | "too_big";

export type AppIconInspection =
  | { ok: true; icon: AppIconInfo }
  | { ok: false; problem: AppIconProblem; message: string };

export function isAppIconSource(value: unknown): value is AppIconSource {
  return typeof value === "string" && (APP_ICON_SOURCES as readonly string[]).includes(value);
}

interface Dimensions {
  width: number;
  height: number;
  animated: boolean;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const u16be = (b: Uint8Array, at: number) => (b[at]! << 8) | b[at + 1]!;
const u32be = (b: Uint8Array, at: number) =>
  ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
const u16le = (b: Uint8Array, at: number) => b[at]! | (b[at + 1]! << 8);
const u24le = (b: Uint8Array, at: number) => b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16);
const u32le = (b: Uint8Array, at: number) =>
  (b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16) | (b[at + 3]! << 24)) >>> 0;
const ascii = (b: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...b.subarray(at, at + length));

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  return bytes.length >= prefix.length && prefix.every((value, index) => bytes[index] === value);
}

function detectFormat(bytes: Uint8Array): AppIconFormat | null {
  if (startsWith(bytes, PNG_SIGNATURE)) return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "jpeg";
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP")
    return "webp";
  return null;
}

function looksLikeSvg(bytes: Uint8Array): boolean {
  const head = ascii(bytes, 0, Math.min(bytes.length, 1024)).toLowerCase();
  return head.includes("<svg");
}

function pngDimensions(bytes: Uint8Array): Dimensions | null {
  if (bytes.length < 33 || ascii(bytes, 12, 4) !== "IHDR") return null;
  const width = u32be(bytes, 16);
  const height = u32be(bytes, 20);
  let animated = false;
  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const length = u32be(bytes, offset);
    const type = ascii(bytes, offset + 4, 4);
    if (type === "acTL") animated = true;
    if (type === "IDAT" || type === "IEND") break;
    offset += 12 + length;
  }
  return { width, height, animated };
}

function isStartOfFrame(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

function jpegDimensions(bytes: Uint8Array): Dimensions | null {
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    while (bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) return null;
    const marker = bytes[offset]!;
    offset++;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (marker === 0xd9 || marker === 0xda) return null;
    if (offset + 2 > bytes.length) return null;
    const length = u16be(bytes, offset);
    if (length < 2) return null;
    if (isStartOfFrame(marker)) {
      if (offset + 7 > bytes.length) return null;
      return { height: u16be(bytes, offset + 3), width: u16be(bytes, offset + 5), animated: false };
    }
    offset += length;
  }
  return null;
}

function webpDimensions(bytes: Uint8Array): Dimensions | null {
  if (bytes.length < 30) return null;
  const chunk = ascii(bytes, 12, 4);
  if (chunk === "VP8 ") {
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    return {
      width: u16le(bytes, 26) & 0x3fff,
      height: u16le(bytes, 28) & 0x3fff,
      animated: false,
    };
  }
  if (chunk === "VP8L") {
    if (bytes[20] !== 0x2f) return null;
    const bits = u32le(bytes, 21);
    return {
      width: (bits & 0x3fff) + 1,
      height: ((bits >>> 14) & 0x3fff) + 1,
      animated: false,
    };
  }
  if (chunk === "VP8X") {
    return {
      width: u24le(bytes, 24) + 1,
      height: u24le(bytes, 27) + 1,
      animated: (bytes[20]! & 0x02) !== 0,
    };
  }
  return null;
}

const DIMENSIONS: Record<AppIconFormat, (bytes: Uint8Array) => Dimensions | null> = {
  png: pngDimensions,
  jpeg: jpegDimensions,
  webp: webpDimensions,
};

function kib(bytes: number): string {
  return `${Math.round(bytes / 1024)} KiB`;
}

function refuse(problem: AppIconProblem, message: string): AppIconInspection {
  return { ok: false, problem, message };
}

/**
 * Whether these bytes may be an app icon: a static PNG, JPEG or WebP, square, between
 * {@link APP_ICON_LIMITS}' sides and under its size. The format comes from the bytes, never from a
 * file name or a declared content type. SVG is refused: it can carry script, and sanitising it
 * safely needs a parser this package will not depend on.
 */
export function inspectAppIcon(bytes: Uint8Array): AppIconInspection {
  const { maxBytes, minSide, maxSide } = APP_ICON_LIMITS;
  if (bytes.length === 0) return refuse("empty", "The icon file is empty.");
  if (bytes.length > maxBytes)
    return refuse(
      "too_large",
      `The icon is ${kib(bytes.length)}; it must be at most ${kib(maxBytes)}.`,
    );

  const format = detectFormat(bytes);
  if (!format) {
    if (looksLikeSvg(bytes))
      return refuse("svg", "SVG icons are not accepted; use a PNG, JPEG or WebP.");
    return refuse("unsupported", "The icon must be a PNG, JPEG or WebP image.");
  }

  const dimensions = DIMENSIONS[format](bytes);
  if (!dimensions || dimensions.width === 0 || dimensions.height === 0)
    return refuse("corrupt", `The icon is not a readable ${format.toUpperCase()} image.`);

  const { width, height } = dimensions;
  if (dimensions.animated) return refuse("animated", "The icon must not be animated.");
  if (width !== height)
    return refuse("not_square", `The icon is ${width}×${height}; it must be square.`);
  if (width < minSide)
    return refuse(
      "too_small",
      `The icon is ${width}×${height}; it must be at least ${minSide}×${minSide}.`,
    );
  if (width > maxSide)
    return refuse(
      "too_big",
      `The icon is ${width}×${height}; it must be at most ${maxSide}×${maxSide}.`,
    );

  return {
    ok: true,
    icon: {
      format,
      contentType: APP_ICON_CONTENT_TYPES[format],
      width,
      height,
      bytes: bytes.length,
    },
  };
}
