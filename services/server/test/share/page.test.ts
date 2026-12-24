import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { shareToken } from "../../src/services/share-links/token";
import { IPHONE, pathOf, shareContext, type ShareContext } from "./support";

let share: ShareContext;

beforeEach(async () => {
  share = await shareContext();
});
afterEach(async () => {
  await share.ctx.close();
});

describe("the public page", () => {
  it("shows the app and one download to a phone without an account", async () => {
    await share.upload("dev", "1.4.2", 14);
    const { status, headers, html } = await share.open(await share.shareChannel());
    expect(status).toBe(200);
    expect(headers.get("content-type")).toContain("text/html");
    expect(html).toContain("<bdi>Acme</bdi></h1>");
    expect(html).toContain("1.4.2");
    expect(html).toMatch(/class="notes" dir="auto">First line of 1\.4\.2\r?\n/);
    expect(html).toContain("allow your browser to install apps");
    expect(html.match(/<a /g)).toHaveLength(1);
  });

  it("escapes what people typed, and says nothing about who shares it", async () => {
    await share.upload("dev", "1.4.2", 14);
    const { html } = await share.open(await share.shareChannel());
    expect(html).toContain("Second &lt;b&gt;line&lt;/b&gt;");
    expect(html).not.toContain("owner@acme.test");
    expect(html).not.toContain("Org com.acme.app");
    expect(html).not.toContain("com.acme.app");
  });

  it("stays out of search engines and caches, and can run nothing", async () => {
    await share.upload("dev", "1.4.2", 14);
    const { headers, html } = await share.open(await share.shareChannel());
    expect(headers.get("x-robots-tag")).toContain("noindex");
    expect(headers.get("cache-control")).toBe("no-store");
    expect(headers.get("access-control-allow-origin")).toBeNull();
    const policy = headers.get("content-security-policy") ?? "";
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toContain("unsafe-inline");
    expect(html).not.toContain("<script");
    const style = /<style>([\s\S]*?)<\/style>/.exec(html)![1]!;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(style));
    expect(policy).toContain(`'sha256-${Buffer.from(digest).toString("base64")}'`);
  });

  it("speaks the visitor's language, right to left in Arabic", async () => {
    await share.upload("dev", "1.4.2", 14);
    const link = await share.shareChannel();
    const french = await share.open(link, { "accept-language": "fr-DZ,fr;q=0.9,en;q=0.5" });
    expect(french.html).toContain('lang="fr" dir="ltr"');
    expect(french.html).toContain("Télécharger");
    const arabic = await share.open(link, { "accept-language": "de, ar;q=0.8, en;q=0.2" });
    expect(arabic.html).toContain('lang="ar" dir="rtl"');
    expect((await share.open(link, { "accept-language": "de" })).html).toContain('lang="en"');
  });

  it("offers an iPhone no download it could not install", async () => {
    await share.upload("dev", "1.4.2", 14);
    const { html } = await share.open(await share.shareChannel(), { "user-agent": IPHONE });
    expect(html).toContain("Android phone");
    expect(html).not.toContain("<a ");
  });

  it("answers a link nobody made like one that was mistyped", async () => {
    const link = await share.shareChannel();
    const mistyped = {
      ...link,
      url: `${link.url!.slice(0, -1)}${link.url!.endsWith("A") ? "B" : "A"}`,
    };
    const forged = shareToken("another-server-secret-long-enough-0", link.id);
    for (const path of [
      pathOf(mistyped),
      `/api/share/${forged}`,
      "/api/share/x",
      "/api/share/x/y/z",
    ]) {
      const response = await share.ctx.request(path);
      expect(response.status).toBe(404);
      expect(await response.text()).toContain("This link doesn’t work");
    }
  });

  it("slows a flood from one address with a page, not a JSON error", async () => {
    let last = await share.ctx.request("/api/share/x");
    for (let i = 0; i < 320 && last.status !== 429; i++)
      last = await share.ctx.request("/api/share/x");
    expect(last.status).toBe(429);
    expect(Number(last.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await last.text()).toContain("Wait a minute");
  });
});
