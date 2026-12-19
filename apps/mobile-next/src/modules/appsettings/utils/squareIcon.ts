const SIDE = 512;
const QUALITIES = [0.92, 0.85, 0.75, 0.6];
const BUDGET = 480 * 1024;

export interface SquareIcon {
  bytes: Uint8Array<ArrayBuffer>;
  contentType: "image/webp";
  side: number;
  url: string;
}

async function encode(canvas: OffscreenCanvas | HTMLCanvasElement, quality: number): Promise<Blob> {
  if ("convertToBlob" in canvas) return canvas.convertToBlob({ type: "image/webp", quality });
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("This phone could not encode the image"))),
      "image/webp",
      quality,
    ),
  );
}

function surface(side: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(side, side);
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  return canvas;
}

/**
 * Turns any picked image into what the server accepts by construction: the centre square, at most
 * 512 px, as a static WebP well under the size cap - so a photo straight from the camera works.
 * Orientation follows the file's EXIF, as the gallery shows it. A source smaller than the server's
 * minimum is sent at its own size and the server's refusal says why.
 */
export async function squareIcon(file: Blob): Promise<SquareIcon> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const crop = Math.min(bitmap.width, bitmap.height);
    const side = Math.min(crop, SIDE);
    const canvas = surface(side);
    const context = canvas.getContext("2d") as
      | OffscreenCanvasRenderingContext2D
      | CanvasRenderingContext2D
      | null;
    if (!context) throw new Error("This phone could not prepare the image");
    context.imageSmoothingQuality = "high";
    context.drawImage(
      bitmap,
      (bitmap.width - crop) / 2,
      (bitmap.height - crop) / 2,
      crop,
      crop,
      0,
      0,
      side,
      side,
    );
    let blob: Blob | null = null;
    for (const quality of QUALITIES) {
      blob = await encode(canvas, quality);
      if (blob.size <= BUDGET) break;
    }
    if (!blob || blob.type !== "image/webp")
      throw new Error("This phone cannot encode WebP images");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { bytes, contentType: "image/webp", side, url: URL.createObjectURL(blob) };
  } finally {
    bitmap.close();
  }
}
