import { apkFileName } from "@capuchoo/core";
import { Hono } from "hono";
import { baseUrl } from "../http/body";
import type { AppContext, AppEnv } from "../http/context";
import { appIconUrl } from "../http/serializers";
import { HttpError, tooManyRequests } from "../lib/errors";
import { loggedPath } from "../lib/logged-path";
import { RateLimiter } from "../lib/rate-limit";
import { countShareDownload } from "../repositories/share-links";
import { artefactUrl } from "../services/artefact-links";
import { openShareLink, type ClosedReason } from "../services/share-links/open-link";
import { closedPage } from "../services/share-links/page/closed-page";
import { downloadPage } from "../services/share-links/page/download-page";
import { pageLanguage } from "../services/share-links/page/language";
import type { PageTexts } from "../services/share-links/page/texts";
import { PAGE_STYLES_HASH } from "../services/share-links/page/styles";

/** Where a public link opens; under `/api` because that is what every deployment routes here. */
export const SHARE_PATH = "/api/share";

/** A whole mobile network can share one address, so this only stops a flood. */
const BURST = 300;
const PER_SECOND = 5;

const CLOSED_STATUS: Record<ClosedReason, 404 | 410> = {
  unknown: 404,
  unavailable: 404,
  expired: 410,
  turned_off: 410,
};

const APPLE = /iPhone|iPad|iPod/;

function externalOrigin(iconUrl: string | null): string {
  return iconUrl && URL.canParse(iconUrl) ? ` ${new URL(iconUrl).origin}` : "";
}

/** Only this page's own stylesheet and the app's icon load; nothing can run, post or frame it. */
function pageHeaders(c: AppContext, iconUrl: string | null = null): void {
  c.header(
    "content-security-policy",
    `default-src 'none'; style-src '${PAGE_STYLES_HASH}'; img-src 'self'${externalOrigin(iconUrl)}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  );
  c.header("cache-control", "no-store");
  c.header("x-robots-tag", "noindex, nofollow");
}

const languageOf = (c: AppContext) => pageLanguage(c.req.header("accept-language"));

function closed(c: AppContext, reason: keyof PageTexts["closed"], status: number) {
  pageHeaders(c);
  return c.html(closedPage(languageOf(c), reason), status as 404);
}

/**
 * The page someone without an account opens to download a build, and the download itself. It asks
 * for no credential and says nothing beyond that one build; the token is the whole permission.
 */
export function sharePageRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const perIp = new RateLimiter(BURST, PER_SECOND);

  router.use("*", async (c, next) => {
    const wait = perIp.take(c.get("clientIp"));
    if (wait) throw tooManyRequests(wait);
    return next();
  });

  router.onError((error, c) => {
    if (error instanceof HttpError && error.status === 429) {
      c.header("retry-after", String(error.details?.retry_after ?? 1));
      return closed(c, "busy", 429);
    }
    c.get("logger").error("share page failed", { error, path: loggedPath(c.req.path) });
    return closed(c, "failed", 500);
  });

  router.get("/:token", async (c) => {
    const opened = await openShareLink(c.get("deps"), c.req.param("token"));
    if (!opened.open) return closed(c, opened.reason, CLOSED_STATUS[opened.reason]);
    pageHeaders(c, appIconUrl(opened.app, ""));
    return c.html(
      downloadPage({
        ...opened,
        language: languageOf(c),
        origin: baseUrl(c),
        downloadPath: `${SHARE_PATH}/${c.req.param("token")}/download`,
        apple: APPLE.test(c.req.header("user-agent") ?? ""),
      }),
    );
  });

  router.get("/:token/download", async (c) => {
    const deps = c.get("deps");
    const opened = await openShareLink(deps, c.req.param("token"));
    if (!opened.open) return closed(c, opened.reason, CLOSED_STATUS[opened.reason]);
    const { app, build, link } = opened;
    const url = await artefactUrl(
      deps,
      baseUrl(c),
      build.storage_key,
      apkFileName(app.name, build.version_name),
    );
    if (c.req.method === "GET")
      deps.tasks.run("share download", () => countShareDownload(deps.db, link.id, deps.now()), {
        droppable: true,
      });
    c.header("cache-control", "no-store");
    c.header("x-robots-tag", "noindex, nofollow");
    return c.redirect(url, 302);
  });

  router.all("*", (c) => closed(c, "unknown", 404));

  return router;
}
