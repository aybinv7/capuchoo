import type { CatalogueRow } from "./parse-catalogue";

export interface DeviceModelName {
  model: string;
  /** Lowercase manufacturer this name holds for, or empty when the code means one phone anywhere. */
  maker: string;
  name: string;
}

/** Beyond this many names for one code, showing the code itself says more. */
const MAX_NAMES = 2;

const comparable = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** "Samsung Galaxy S9" without its brand; "Redmi Note 14" from Redmi becomes "Note 14". */
function withoutBrand(name: string, brand: string): string {
  const prefix = `${brand.toLowerCase()} `;
  return brand && name.toLowerCase().startsWith(prefix) ? name.slice(prefix.length) : name;
}

/** The brand as the name itself spells it, so "realme C55" is not turned into "Realme C55". */
function spelledBrand(names: readonly string[], brand: string): string {
  const spelled = names.find((name) => withoutBrand(name, brand) !== name);
  return spelled ? spelled.slice(0, brand.length) : brand;
}

/**
 * What a brand's rows call a model, or null when they say nothing better than the code does. Some
 * codes were sold under two names; both are shown, since picking one would be a guess.
 */
function nameOf(model: string, brand: string, names: readonly string[]): string | null {
  const code = comparable(withoutBrand(model, brand));
  const distinct = new Map<string, string>();
  for (const name of names) {
    const short = withoutBrand(name, brand);
    const key = comparable(short);
    if (key && key !== comparable(brand) && !distinct.has(key)) distinct.set(key, short);
  }
  const codeIsItsName = distinct.delete(code) && model.includes(" ");
  if (codeIsItsName || distinct.size === 0 || distinct.size > MAX_NAMES) return null;

  const sorted = [...distinct.values()].sort((a, b) => a.localeCompare(b, "en"));
  return `${spelledBrand(names, brand)} ${sorted.join(" / ")}`.trim();
}

/**
 * Turns the catalogue into one name per model code. A code several brands use is stored per brand,
 * and only a device whose manufacturer is that brand gets the name.
 */
export function marketingNames(rows: readonly CatalogueRow[]): DeviceModelName[] {
  const models = new Map<string, Map<string, { brand: string; names: string[] }>>();
  for (const { brand, name, model } of rows) {
    const brands = models.get(model) ?? new Map<string, { brand: string; names: string[] }>();
    models.set(model, brands);
    const maker = brand.toLowerCase();
    const entry = brands.get(maker);
    if (entry) entry.names.push(name);
    else brands.set(maker, { brand, names: [name] });
  }

  const named: DeviceModelName[] = [];
  for (const [model, brands] of models) {
    for (const [maker, { brand, names }] of brands) {
      const name = nameOf(model, brand, names);
      if (name) named.push({ model, maker: brands.size === 1 ? "" : maker, name });
    }
  }
  return named;
}
