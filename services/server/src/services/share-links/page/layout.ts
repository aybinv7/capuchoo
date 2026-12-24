import { html, raw } from "hono/html";
import type { PageLanguage } from "./language";
import { PAGE_STYLES } from "./styles";

export type Markup = ReturnType<typeof html>;

const STYLE_ELEMENT = raw(`<style>${PAGE_STYLES}</style>`);

/** The document around either page; both ask search engines to leave them out. */
export function pageDocument(input: {
  language: PageLanguage;
  title: string;
  head?: Markup;
  body: Markup;
}): Markup {
  return html`<!doctype html>
    <html lang="${input.language}" dir="${input.language === "ar" ? "rtl" : "ltr"}">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex, nofollow" />
        <meta name="format-detection" content="telephone=no" />
        <title>${input.title}</title>
        ${input.head ?? ""} ${STYLE_ELEMENT}
      </head>
      <body>
        ${input.body}
      </body>
    </html>`;
}
