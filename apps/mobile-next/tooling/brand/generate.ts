import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { VARIANTS } from "./variants.ts";

/**
 * Writes the logo sources into each flavour's asset directory, where the Capuchoo CLI's build
 * runs @capacitor/assets on them. Edit the geometry in src/shared/brand/markGeometry.ts, run `pnpm run brand`, commit.
 */
const FLAVOURS = ["dev", "staging", "prod"] as const;
const appDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

for (const flavour of FLAVOURS) {
  for (const [name, svg] of Object.entries(VARIANTS)) {
    const path = join(appDir, "build", flavour, "assets", name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, svg);
  }
}
console.log(`logo written for ${FLAVOURS.join(", ")}`);
