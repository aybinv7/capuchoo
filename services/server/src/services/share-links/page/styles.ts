import { createHash } from "node:crypto";

/** Bench ink on paper, in the visitor's own light or dark, with the phone's own typeface. */
export const PAGE_STYLES = `
:root{color-scheme:light dark;--paper:#f3eee3;--panel:#faf7f0;--ink:#1d1b17;--soft:#5f594c;--line:#d9d2c2}
@media (prefers-color-scheme:dark){:root{--paper:#171511;--panel:#211e19;--ink:#f3eee3;--soft:#b3ab9b;--line:#38342c}}
*{box-sizing:border-box}
body{margin:0;min-height:100svh;background:var(--paper);color:var(--ink);font:400 1rem/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-text-size-adjust:100%}
main{max-width:30rem;margin-inline:auto;padding:max(3rem,9svh) 1.5rem 3rem;display:flex;flex-direction:column;gap:2rem}
header{display:flex;align-items:center;gap:1.125rem}
.icon{flex:none;width:5rem;height:5rem;border-radius:1.375rem;object-fit:cover;background:var(--panel)}
.letter{display:grid;place-items:center;background:var(--ink);color:var(--paper);font-size:2.25rem;font-weight:600}
h1{margin:0;font-size:clamp(1.625rem,7vw,2.125rem);line-height:1.15;letter-spacing:-.02em;font-weight:650;overflow-wrap:anywhere}
[dir=rtl] h1{letter-spacing:0}
header p{margin:.25rem 0 0;color:var(--soft)}
.get{display:flex;align-items:center;justify-content:center;gap:.625rem;min-height:3.75rem;padding:.75rem 1.5rem;border-radius:1.875rem;background:var(--ink);color:var(--paper);font-size:1.125rem;font-weight:600;text-decoration:none;transition:border-radius .2s ease}
.get:active{border-radius:1rem}
.get:focus-visible{outline:3px solid var(--ink);outline-offset:3px}
.get svg{width:1.5rem;height:1.5rem}
.how{margin:1rem 0 0;color:var(--soft)}
dl{margin:0;border-block:1px solid var(--line)}
dl div{display:flex;justify-content:space-between;gap:1.5rem;padding:.75rem 0}
dl div+div{border-top:1px solid var(--line)}
dt{color:var(--soft)}
dd{margin:0;text-align:end;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
h2{margin:0 0 .5rem;font-size:1.0625rem;font-weight:650}
.notes{margin:0;white-space:pre-line;overflow-wrap:anywhere}
.closed{min-height:100svh;justify-content:center;gap:.75rem;padding-block:3rem}
.closed p{margin:0;color:var(--soft);font-size:1.0625rem}
.note{margin:0;color:var(--soft);font-size:.875rem}
@media (prefers-reduced-motion:reduce){.get{transition:none}}
`;

/** Names the one stylesheet the page may use, so its policy needs no `unsafe-inline`. */
export const PAGE_STYLES_HASH = `sha256-${createHash("sha256").update(PAGE_STYLES).digest("base64")}`;
