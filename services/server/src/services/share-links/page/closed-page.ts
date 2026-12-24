import { html } from "hono/html";
import type { PageLanguage } from "./language";
import { pageDocument, type Markup } from "./layout";
import { PAGE_TEXTS, type PageTexts } from "./texts";

/** The page of a link that gives nothing: why, and what to do. It never names the app. */
export function closedPage(language: PageLanguage, reason: keyof PageTexts["closed"]): Markup {
  const { title, text } = PAGE_TEXTS[language].closed[reason];
  return pageDocument({
    language,
    title,
    body: html`<main class="closed">
      <h1>${title}</h1>
      <p>${text}</p>
    </main>`,
  });
}
