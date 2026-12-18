# JobZone maintenance notes

## 2026-12-18 — inline styles fully removed (CSP stage B)
- Policy: `style-src 'self'` (no unsafe-inline). Anything with a `style=` attribute or `<style>` block WILL break visually.
- New code must use utility classes from `css/util.css` (naming: mt-10 = margin-top:10px, fs-13 = font-size:13px, flex-1, fw-700, …). Add new rules there, not inline.
- Dynamic values: put them in `data-style="…"` and call `styleify(root)` after innerHTML insertion (see vendor/app.js feed render, dashboard #market).
- Generated pages (tools/generate_static.mjs) emit links to css/jobpage.css + css/util.css — keep template and post-processed output identical.
- Service worker: bump `V` in sw.js and list new css/js files in PRE when adding assets.
- Verification recipe: curl -sI for the policy header; curl a page and grep -c '<style\| style="' (must be 0); browser-computed-style spot check.
