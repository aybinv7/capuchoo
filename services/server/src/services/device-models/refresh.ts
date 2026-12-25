import type { Deps } from "../../http/context";
import {
  findCatalogue,
  markCatalogueChecked,
  replaceDeviceModels,
} from "../../repositories/device-models";
import { marketingNames } from "./marketing-names";
import { decodeCatalogue, parseCatalogue } from "./parse-catalogue";

const REFRESH_EVERY_MS = 7 * 86_400_000;
const TICK_MS = 6 * 60 * 60 * 1000;
const FIRST_TICK_MS = 10_000;
const DOWNLOAD_TIMEOUT_MS = 60_000;
const MAX_BYTES = 32 * 1024 * 1024;

/** The real list names tens of thousands; far fewer means a truncated or changed file. */
const MIN_NAMES = 5000;

export type CatalogueOutcome = "disabled" | "fresh" | "unchanged" | "updated";

async function download(response: Response): Promise<Uint8Array> {
  if (Number(response.headers.get("content-length") ?? 0) > MAX_BYTES)
    throw new Error("The device catalogue is larger than expected");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new Error("The device catalogue is larger than expected");
  return bytes;
}

/**
 * Brings the names of model codes up to date, at most weekly and only when the list changed.
 * Nothing about the fleet is sent: it is a plain download of a public file. Throws when the list
 * cannot be fetched or read, and the names already stored stay.
 */
export async function refreshDeviceModels(
  deps: Pick<Deps, "db" | "config" | "now">,
  fetcher: typeof globalThis.fetch = globalThis.fetch,
  minNames = MIN_NAMES,
): Promise<CatalogueOutcome> {
  const source = deps.config.DEVICE_CATALOGUE_URL;
  if (source === "off") return "disabled";

  const now = deps.now();
  const known = await findCatalogue(deps.db, source);
  if (known && now.getTime() - known.checked_at.getTime() < REFRESH_EVERY_MS) return "fresh";

  const response = await fetcher(source, {
    headers: known?.etag ? { "if-none-match": known.etag } : {},
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (response.status === 304 && known) {
    await markCatalogueChecked(deps.db, { ...known, checked_at: now });
    return "unchanged";
  }
  if (!response.ok) throw new Error(`The device catalogue answered ${response.status}`);

  const names = marketingNames(parseCatalogue(decodeCatalogue(await download(response))));
  if (names.length < minNames)
    throw new Error(`The device catalogue names only ${names.length} models`);
  await replaceDeviceModels(deps.db, names, {
    source,
    etag: response.headers.get("etag"),
    checked_at: now,
  });
  return "updated";
}

/** Checks shortly after start and then every six hours; returns a stop function. */
export function scheduleDeviceModels(deps: Deps): () => void {
  const tick = () =>
    void refreshDeviceModels(deps)
      .then((outcome) => {
        if (outcome === "updated") deps.logger.info("device names updated");
      })
      .catch((error: unknown) =>
        deps.logger.warn("device names not updated; devices show their model codes", { error }),
      );
  const first = setTimeout(tick, FIRST_TICK_MS);
  const timer = setInterval(tick, TICK_MS);
  first.unref();
  timer.unref();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
