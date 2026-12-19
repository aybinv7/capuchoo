import { describe, expect, it } from "vite-plus/test";
import { APP_ICON_LIMITS, inspectAppIcon, isAppIconSource } from "./app-icon.js";

const be32 = (value: number) => [
  (value >>> 24) & 0xff,
  (value >>> 16) & 0xff,
  (value >>> 8) & 0xff,
  value & 0xff,
];
const text = (value: string) => Array.from(new TextEncoder().encode(value));

function png(width: number, height: number, options: { animated?: boolean } = {}): Uint8Array {
  const chunk = (type: string, data: number[]) => [
    ...be32(data.length),
    ...text(type),
    ...data,
    0,
    0,
    0,
    0,
  ];
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...chunk("IHDR", [...be32(width), ...be32(height), 8, 6, 0, 0, 0]),
    ...(options.animated ? chunk("acTL", [...be32(2), ...be32(0)]) : []),
    ...chunk("IDAT", [0, 0]),
  ]);
}

function jpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0x00,
    0x10,
    ...text("JFIF"),
    0,
    1,
    1,
    0,
    0,
    1,
    0,
    1,
    0,
    0,
    0xff,
    0xff,
    0xc2,
    0x00,
    0x11,
    8,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    3,
    ...Array.from({ length: 9 }, () => 0),
    0xff,
    0xd9,
  ]);
}

function webp(chunk: "VP8 " | "VP8L" | "VP8X", width: number, height: number, flags = 0) {
  const bytes = new Uint8Array(40);
  bytes.set(text("RIFF"), 0);
  bytes.set(text("WEBP"), 8);
  bytes.set(text(chunk), 12);
  if (chunk === "VP8 ") {
    bytes.set([0x9d, 0x01, 0x2a], 23);
    bytes.set([width & 0xff, (width >> 8) & 0x3f, height & 0xff, (height >> 8) & 0x3f], 26);
  } else if (chunk === "VP8L") {
    const bits = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14);
    bytes[20] = 0x2f;
    bytes.set([bits & 0xff, (bits >>> 8) & 0xff, (bits >>> 16) & 0xff, (bits >>> 24) & 0xff], 21);
  } else {
    bytes[20] = flags;
    const w = width - 1;
    const h = height - 1;
    bytes.set([w & 0xff, (w >> 8) & 0xff, (w >> 16) & 0xff], 24);
    bytes.set([h & 0xff, (h >> 8) & 0xff, (h >> 16) & 0xff], 27);
  }
  return bytes;
}

describe("inspectAppIcon", () => {
  it.each([
    ["PNG", png(512, 512), "image/png"],
    ["JPEG", jpeg(256, 256), "image/jpeg"],
    ["lossy WebP", webp("VP8 ", 192, 192), "image/webp"],
    ["lossless WebP", webp("VP8L", 1024, 1024), "image/webp"],
    ["extended WebP", webp("VP8X", 48, 48), "image/webp"],
  ])("reads a %s's dimensions from its header", (_name, bytes, contentType) => {
    expect(inspectAppIcon(bytes)).toMatchObject({
      ok: true,
      icon: { contentType, bytes: bytes.length },
    });
  });

  it.each([
    ["an empty file", new Uint8Array(), "empty"],
    ["an SVG", new Uint8Array(text('<?xml version="1.0"?><svg xmlns="x"/>')), "svg"],
    ["a GIF", new Uint8Array(text("GIF89a....")), "unsupported"],
    ["a truncated PNG", png(512, 512).subarray(0, 20), "corrupt"],
    ["an animated PNG", png(512, 512, { animated: true }), "animated"],
    ["an animated WebP", webp("VP8X", 512, 512, 0x02), "animated"],
    ["a wide PNG", png(1024, 512), "not_square"],
    ["a tiny JPEG", jpeg(32, 32), "too_small"],
    ["a huge WebP", webp("VP8L", 2048, 2048), "too_big"],
  ])("refuses %s", (_name, bytes, problem) => {
    expect(inspectAppIcon(bytes)).toMatchObject({
      ok: false,
      problem,
      message: expect.stringMatching(/\S/),
    });
  });

  it("refuses a file over the size cap before reading it", () => {
    const bytes = new Uint8Array(APP_ICON_LIMITS.maxBytes + 1);
    bytes.set(png(512, 512));
    const result = inspectAppIcon(bytes);
    expect(result).toMatchObject({ ok: false, problem: "too_large" });
  });
});

describe("isAppIconSource", () => {
  it("knows the two sources and nothing else", () => {
    expect(isAppIconSource("dashboard")).toBe(true);
    expect(isAppIconSource("cli")).toBe(true);
    expect(isAppIconSource("upload")).toBe(false);
    expect(isAppIconSource(null)).toBe(false);
  });
});
