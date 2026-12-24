export const PAGE_LANGUAGES = ["en", "fr", "ar"] as const;
export type PageLanguage = (typeof PAGE_LANGUAGES)[number];

const MAX_HEADER = 256;

/** The visitor's first language this page is written in, from `Accept-Language`; English otherwise. */
export function pageLanguage(header: string | undefined): PageLanguage {
  const wanted = (header ?? "")
    .slice(0, MAX_HEADER)
    .split(",")
    .map((entry) => {
      const [tag = "", ...parameters] = entry.trim().toLowerCase().split(";");
      const quality = parameters.find((parameter) => parameter.trim().startsWith("q="));
      return { language: tag.split("-")[0], weight: quality ? Number(quality.trim().slice(2)) : 1 };
    })
    .filter((entry) => entry.weight > 0)
    .sort((left, right) => right.weight - left.weight);
  for (const { language } of wanted) {
    const known = PAGE_LANGUAGES.find((candidate) => candidate === language);
    if (known) return known;
  }
  return "en";
}
