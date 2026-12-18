# JobZone — free job board (jobzone.pages.dev)

> **Maintenance runbook: [`docs/MAINTENANCE.md`](docs/MAINTENANCE.md) — read it before changing anything.** Verified 2026-12-18.
> Status: feed 527 real jobs / cap 3000 · collection loop autonomous (6-hourly, flock single-instance) · login + relay sync working.

Free job board for Germany/EU: real listings with direct apply links, no accounts needed to browse,
Nostr-key identity (NIP-07 or in-browser keygen) to apply/post, relay sync beta, auto-translation, live map.
Revenue = featured ad slots only (EUR 29/week). Static site, Cloudflare Pages, auto-deploy on push to `main`.

## Data flow (how the site stays fresh)
```
scraper/agent.py  --scrapes-->  data/scraped.json   (append-only dedup store, committed)
        |                                 |
        |                       tools/generate_static.mjs  (reads scraped.json ONLY)
        |                                 |
        +-- git pull --rebase -------> data/jobs.json, job/*.html, city/, c/, cities.html,
                                        sitemap.xml, llms-full.txt + SEO pills injected into index.html
        +-- git commit + push --> Cloudflare Pages auto-deploy (~60 s)
```
**The generator NEVER reads index.html for job data** — it only injects between the
`<!--GEN:CITYPILLS-->` / `<!--GEN:CATPILLS-->` markers in index.html. Job data comes from `data/scraped.json`, full stop.

### Running the collection loop
```bash
ps aux | grep "agent.py --loop" | grep -v grep   # ALWAYS check first — ONE instance max, two race on git
nohup python3 scraper/agent.py --loop 6 >> scraper/loop.log 2>&1 &   # 6 h cycle
```
Each pass: scrape free sources → Adzuna (budget-guarded) → regenerate static pages → commit + push.
Manual rebuild (no scraping): `node tools/generate_static.mjs`.

## File map — what each thing is and why
| File | What / why |
|---|---|
| `index.html` | Hand-written SPA shell: age gate, signup screens, feed, jobs map, settings, SEO sections. **Do not regenerate — hand-maintained.** Generator only touches the two `<!--GEN:*-->` pill blocks. |
| `vendor/nostr.js` | **Identity engine** (95 KB ES module): keygen, NIP-07 login, relay client, signup flow, `window.__flow`. Loaded via `<script type="module" src="/vendor/nostr.js">` in index.html — **that tag is load-bearing; removing it kills login** (happened 2026-12-18). |
| `vendor/leaflet.js` | Map library, preloaded, executed on first map open. |
| `_headers` | Cloudflare headers: CSP, XFO, HSTS, Referrer-Policy, Permissions-Policy, cache rules. **CSP `connect-src` must keep bare `wss:`** or relay sync hangs on "Connecting…" (happened 2026-12-18). |
| `_routes.json` | Pages Functions routing (tiles proxy). |
| `sw.js` | Service worker (PWA offline cache). **Bump its version string on every deploy** or users keep stale assets. |
| `manifest.webmanifest`, icons, favicons | PWA + branding (teal briefcase+pin). |
| `data/scraped.json` | Append-only raw scrape store (423 jobs). Source of truth for regeneration. Dedup by id; never hand-edit. |
| `data/jobs.json` | GENERATED machine catalog (dashboard + AI agents). Never hand-edit. |
| `data/ledger.json` | Banner inventory + sales transactions (committed). |
| `job/*.html` (423), `city/*.html` (3), `c/*.html` (11), `cities.html` | GENERATED landing/detail pages, JSON-LD, direct apply links. Stale files from removed jobs are not auto-deleted — prune with care. |
| `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt` | SEO + agent discovery (robots explicitly allows AI agents). |
| `scraper/agent.py` | The loop: BA + jobs.de + LD-sitemap scrapers, Adzuna API, salary parsing, budget guards, git sync, static regen. |
| `scraper/sources.json` | Country quotas (population-weighted, target 15 000 jobs) + source registry. Dead sources (e.g. Jooble API) marked, not deleted. |
| `scraper/keys.json` | **Adzuna credentials — gitignored. Never commit, never paste in chat/README.** |
| `scraper/state.json` | Loop state: Adzuna call counter, scrape patterns, pass log. |
| `tools/generate_static.mjs` | Static page generator (Node). |
| `dashboard/` | Owner dashboard (noindex, unlinked): KPIs, ad slots, sales, CSV export. Before launch: put behind auth. |
| `for-employers.html`, `privacy.html`, `design.html` | Advertiser page; privacy; FEATURED-marker design reference. |
| `functions/tiles/[[catchall]].js` | Pages Function: map tile proxy. |

## Credentials (values live on disk, NOT duplicated in docs)
- **GitHub PAT** (push to `github.com/andreashoehn/jobzone`): stored in `.git/gh_credentials` (mode 600), wired via `git config credential.helper`. Fetch/push work out of the box.
- **Adzuna API** (app_id `3fc05b79`): `scraper/keys.json` (gitignored). Budget: **hard cap 25 calls, soft cap 20** — counter incremented BEFORE each call in `scraper/state.json` (`adzuna.used`). As of 2026-12-18: 3 used.
- Rotation recommended (both were shared in a chat session 2026-12-18) — then update the two files above only.

## Do-not-break list
1. Keep `<script type="module" src="/vendor/nostr.js">` in index.html.
2. Keep bare `wss:` in CSP `connect-src` (_headers).
3. One loop instance only; `ps` before starting another.
4. `keys.json` stays gitignored; no secrets in commits (history was audited clean 2026-12-18).
5. Adzuna budget guard stays intact.
6. Bump `sw.js` version when shipping changes.
7. Feed cap `MAX_FEED = 500` in agent.py; fileserver has 16 GB total quota (repo currently ~16 MB, `job/` is the biggest at ~5.5 MB).

## After ANY change — smoke test (grep is not enough, 2026-12-18 lessons)
1. `node tools/generate_static.mjs` → counts sane (`python3 -c "import json;d=json.load(open('data/jobs.json'));print(d['count'])"` — it's a dict, use `d['count']`, not `len(d)`).
2. Commit, push, wait ~60 s.
3. **In a real browser**: age gate → Get started → chips+name → Generate key pair → app opens → relay chip shows "Live · …" (not stuck yellow "Connecting…").
4. `curl -sI` the page: CSP/XFO/HSTS present; `curl` sitemap URLs return 200 (no 308 chains).

## Recording banner sales
1. Chat: "sold feat-berlin-1 to X for EUR 116, 4 weeks from DATE" → agent edits `data/ledger.json` and commits.
2. Or: dashboard → "Recent sales" → Export merged JSON → agent commits.
Before launch: put `/dashboard/` and `data/ledger.json` behind auth.

## SEO status
Indexable: home, 423 job pages, 3 city, 11 category, cities, for-employers. Sitemap submitted-pending:
Search Console + Bing Webmaster when real domain exists (replace jobzone.pages.dev everywhere incl. `BASE` in generator).
