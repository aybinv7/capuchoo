import type { SafeArea } from "@capuchoo/core";
import { rewriteCss, type AssetMap, type RecordingAsset } from "@capuchoo/replay";
import { requestBytes } from "@/shared/api/binary";
import type { Credentials } from "@/shared/api/http";
import { insightsApi } from "@/shared/api/insights";

const PARALLEL = 4;

async function eachLimited<T>(items: readonly T[], limit: number, run: (item: T) => Promise<void>) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await run(items[next++]!);
  });
  await Promise.all(workers);
}

/**
 * Every file a recording references, as blob URLs. The replay frame cannot send the Bearer header,
 * so each asset is fetched here; stylesheets go last, rewritten so their fonts and images point at
 * the blobs and their safe-area insets are the recorded phone's. A file that fails is left out -
 * the screen still plays, missing that image - rather than failing the replay. `release` frees
 * every blob.
 */
export async function loadAssetBlobs(
  credentials: Credentials,
  assets: readonly RecordingAsset[],
  safeArea: SafeArea | null,
  signal: AbortSignal,
): Promise<{ map: AssetMap; release: () => void }> {
  const urls: string[] = [];
  const map = new Map<string, string>();
  const keep = (path: string, blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.push(url);
    map.set(path, url);
  };
  const release = () => {
    for (const url of urls) URL.revokeObjectURL(url);
  };

  const stylesheets = assets.filter((asset) => asset.content_type === "text/css");
  const files = assets.filter((asset) => asset.content_type !== "text/css");
  try {
    await eachLimited(files, PARALLEL, async (asset) => {
      try {
        const bytes = await requestBytes(credentials, insightsApi.assetPath(asset.id), signal);
        keep(asset.path, new Blob([bytes], { type: asset.content_type }));
      } catch (error) {
        if (signal.aborted) throw error;
      }
    });
    const plain = new Map(map);
    await eachLimited(stylesheets, PARALLEL, async (asset) => {
      try {
        const bytes = await requestBytes(credentials, insightsApi.assetPath(asset.id), signal);
        const css = rewriteCss(new TextDecoder().decode(bytes), asset.path, plain, safeArea);
        keep(asset.path, new Blob([css], { type: "text/css" }));
      } catch (error) {
        if (signal.aborted) throw error;
      }
    });
  } catch (error) {
    release();
    throw error;
  }
  return { map, release };
}
