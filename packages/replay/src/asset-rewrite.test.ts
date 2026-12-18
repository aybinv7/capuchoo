import { describe, expect, it } from "vite-plus/test";
import { rewriteCss, rewriteReplayEvent } from "./asset-rewrite";

describe("asset rewriting", () => {
  const assets = new Map([
    ["/assets/index.css", "blob:css"],
    ["/fonts/icons.woff2", "/api/recording-assets/font"],
    ["/img/logo.png", "/api/recording-assets/logo"],
  ]);

  it("points snapshot and mutation URLs at the server's copies", () => {
    const snapshot = {
      type: 2,
      data: {
        node: {
          type: 0,
          childNodes: [
            {
              type: 2,
              tagName: "link",
              attributes: { rel: "stylesheet", href: "https://localhost/assets/index.css" },
            },
            {
              type: 2,
              tagName: "img",
              attributes: { src: "https://localhost/img/logo.png", srcset: "x 2x" },
            },
            { type: 2, tagName: "img", attributes: { src: "https://cdn.test/other.png" } },
          ],
        },
      },
    };
    rewriteReplayEvent(snapshot, assets);
    const children = snapshot.data.node.childNodes;
    expect(children[0]!.attributes.href).toBe("blob:css");
    expect(children[1]!.attributes).toEqual({ src: "/api/recording-assets/logo" });
    expect(children[2]!.attributes.src).toBe("https://cdn.test/other.png");

    const mutation = {
      type: 3,
      data: { source: 0, adds: [], attributes: [{ attributes: { src: "/img/logo.png" } }] },
    };
    rewriteReplayEvent(mutation, assets);
    expect(mutation.data.attributes[0]!.attributes.src).toBe("/api/recording-assets/logo");
  });

  it("resolves a stylesheet's relative url() against where it lived", () => {
    const css =
      '@font-face{src:url("../fonts/icons.woff2")} .a{background:url(data:x)} .b{background:url(missing.png)}';
    expect(rewriteCss(css, "/assets/index.css", assets)).toBe(
      '@font-face{src:url("/api/recording-assets/font")} .a{background:url(data:x)} .b{background:url(missing.png)}',
    );
  });
});
