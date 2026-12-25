/** One line of Google's list of devices certified for Google Play. */
export interface CatalogueRow {
  brand: string;
  name: string;
  model: string;
}

const HEADER = ["Retail Branding", "Marketing Name", "Device", "Model"];

/** The list is published as UTF-16 with a byte order mark; anything else is read as UTF-8. */
export function decodeCatalogue(bytes: Uint8Array): string {
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
  return new TextDecoder(utf16 ? "utf-16le" : "utf-8").decode(bytes);
}

/** Splits one line of quoted CSV; a doubled quote inside a field is a literal quote. */
function splitLine(line: string): string[] {
  const fields: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i]!;
    if (quoted && char === '"' && line[i + 1] === '"') {
      field += '"';
      i++;
    } else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) {
      fields.push(field);
      field = "";
    } else field += char;
  }
  fields.push(field);
  return fields;
}

const clean = (value: string | undefined) =>
  (value ?? "")
    .replace(/\\(['"\\])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Reads the named rows. Throws when the header is not the expected one: a list whose columns moved
 * would otherwise name every phone after something else.
 */
export function parseCatalogue(text: string): CatalogueRow[] {
  const lines = text.split(/\r?\n/);
  const header = splitLine(lines[0]!.replace(/^\uFEFF/, "")).map(clean);
  if (HEADER.some((column, index) => header[index] !== column))
    throw new Error(`Unexpected device catalogue header: ${header.join(", ").slice(0, 200)}`);

  const rows: CatalogueRow[] = [];
  for (const line of lines.slice(1)) {
    if (!line) continue;
    const [brand, name, , model] = splitLine(line).map(clean);
    if (model && name) rows.push({ brand: brand ?? "", name, model });
  }
  return rows;
}
