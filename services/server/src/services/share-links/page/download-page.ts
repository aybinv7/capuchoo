import { html, raw } from "hono/html";
import { appIconUrl } from "../../../http/serializers";
import type { App, NativeBuild, ShareLink } from "../../../db/schema";
import { androidRelease, pageDate, pageSize } from "./format";
import type { PageLanguage } from "./language";
import { pageDocument, type Markup } from "./layout";
import { PAGE_TEXTS } from "./texts";

const DOWNLOAD_ICON = raw(
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11m-4.5-4 4.5 4.5 4.5-4.5M5 20h14"/></svg>`,
);

export interface DownloadPage {
  language: PageLanguage;
  app: App;
  build: NativeBuild;
  link: ShareLink;
  /** This server's public address, which a chat needs to load the preview's icon. */
  origin: string;
  downloadPath: string;
  /** An iPhone or iPad opened it: there is nothing it could install. */
  apple: boolean;
}

function appIcon({ app }: DownloadPage): Markup {
  const url = appIconUrl(app, "");
  if (url)
    return html`<img
      class="icon"
      src="${url}"
      alt=""
      referrerpolicy="no-referrer"
      width="80"
      height="80"
    />`;
  return html`<span class="icon letter" aria-hidden="true"
    >${[...app.name.trim()][0]?.toUpperCase() ?? "A"}</span
  >`;
}

function fact(name: string, value: string): Markup {
  return html`<div>
    <dt>${name}</dt>
    <dd>${value}</dd>
  </div>`;
}

/** The public page of a link that works: which app this is, and one button that downloads it. */
export function downloadPage(page: DownloadPage): Markup {
  const { app, build, link, language } = page;
  const texts = PAGE_TEXTS[language];
  const size = pageSize(Number(build.size_bytes), language);
  const release = androidRelease(build.min_sdk);
  const icon = appIconUrl(app, page.origin);
  return pageDocument({
    language,
    title: `${app.name} ${build.version_name}`,
    head: html`<meta property="og:title" content="${app.name} ${build.version_name}" />
      <meta property="og:description" content="${texts.forAndroid} · ${size}" />
      ${icon ? html`<meta property="og:image" content="${icon}" />` : ""}`,
    body: html`<main>
      <header>
        ${appIcon(page)}
        <div>
          <h1><bdi>${app.name}</bdi></h1>
          <p>${texts.forAndroid}</p>
        </div>
      </header>
      ${
        page.apple
          ? html`<p class="how">${texts.notForIphone}</p>`
          : html`<div>
              <a class="get" href="${page.downloadPath}" rel="nofollow"
                >${DOWNLOAD_ICON}<span>${texts.download}</span></a
              >
              <p class="how">${texts.install}</p>
            </div>`
      }
      <dl>
        ${fact(texts.version, build.version_name)}${fact(texts.size, size)}
        ${fact(texts.date, pageDate(build.created_at, language))}
        ${release ? fact(texts.needs, texts.needsValue(release)) : ""}
      </dl>
      ${
        build.release_notes
          ? html`<section>
              <h2>${texts.notes}</h2>
              <p class="notes" dir="auto">${build.release_notes}</p>
            </section>`
          : ""
      }
      <p class="note">${texts.worksUntil(pageDate(link.expires_at, language))}</p>
    </main>`,
  });
}
