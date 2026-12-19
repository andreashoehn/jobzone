# JobZone — Maintenance Runbook

_Last audited: 2026-12-18 (Sloth). Repo: [github.com/andreashoehn/jobzone](https://github.com/andreashoehn/jobzone) · Live: [jobzone.pages.dev](https://jobzone.pages.dev)_

## 1. Architecture (30-second version)

| Piece | Where | What it does |
|---|---|---|
| Scraper agent | `scraper/agent.py` | Pulls arbeitsagentur.de, adzuna, jobmensa → `data/scraped.json` → regenerates `data/jobs.json`, `job/*.html`, `city/`, `c/`, `sitemap.xml`, `llms-full.txt`. **Sanity gate:** commits/pushes only if `verify_feed()` passes (dup ids, required fields, stale/future dates, MAX_FEED 3000). |
| Loop | `scraper/run_loop.sh` | `flock` single-instance, one `--pass` every 6 h, 60 s auto-restart, cron `@reboot`. Log: `scraper/loop.log`. |
| Site | `index.html` + static pages | Cloudflare Pages, auto-deploys on every push to `main`. SPA logic in `vendor/nostr.js` (generic tab switcher, job cards, favorites). |
| Manual trigger | `functions/api/run.js` + `.github/workflows/scrape-test.yml` | POST `/api/run` (needs `x-run-key`) → GitHub `workflow_dispatch` (smoke or full) → CI runs a pass and `jobzone-bot` commits results. |
| Metrics dashboard | `dashboard/` + `data/*.json` | Live job counts per source; manual-run button. |

## 2. Daily/regular operations

```bash
cd /home/andreas/fileserver/50_Sales/webs/jobzone

# Is the loop alive?  (should print a bash run_loop.sh process)
pgrep -af run_loop.sh || (nohup bash scraper/run_loop.sh >/dev/null 2>&1 & disown)
tail -5 scraper/loop.log          # pass results, warnings

# One-off full pass (commits + pushes itself if verified)
python3 scraper/agent.py --pass

# Quick test pass (tiny limits, no git)
python3 scraper/agent.py --pass --smoke --no-git

# Dry run — no writes at all
python3 scraper/agent.py --pass --dry
```

**Manual CI test:** dashboard button, or
`curl -X POST https://jobzone.pages.dev/api/run -H "x-run-key: $RUN_KEY" -H 'content-type: application/json' -d '{"smoke":true}'`

**After any push:** Cloudflare deploys automatically (~1 min). Verify:
`curl -sI https://jobzone.pages.dev/ | head -1` → `HTTP/2 200`.

## 3. Credentials & security

| Secret | Location | Notes |
|---|---|---|
| Adzuna API key | `scraper/keys.json` (mode 600, **gitignored**) | Budget **20 calls LIFETIME** (Adzuna test quota = 25 TOTAL, not per day — dashboard shows "Pending activation: 25 test calls"). Counter in `state.json['adzuna']`, seeded 10 on 2026-12-19. Overage is billable — only Andreas raises the cap after activating a plan. Rotate key in Adzuna dashboard if leaked. |
| GitHub PAT (push) | `.git/gh_credentials` (mode 600) + git credential helper | Scope: repo `jobzone` only — Contents/Actions/Workflows R/W. Rotate: github.com → Settings → Developer settings. |
| `RUN_KEY`, `GH_TOKEN` | Cloudflare Pages secrets (env of `/api/run`) | Never in the repo. Rotate in Cloudflare dashboard → Pages → jobzone → Settings → Environment variables. |

Security posture (audited 2026-12-18): no secrets in git history (all revisions scanned); `_headers` ships CSP, HSTS, nosniff, frame-ancestors; scraped content escaped, 0 raw HTML/JS injected; run.js validates key before dispatch. **Known soft spot:** CSP allows `'unsafe-inline'` scripts (needed by current SPA) — tighten only with a nonce/build step, test thoroughly.

## 4. Known issues / roadmap

- `jobs.de` extractor broken (JSON-LD is `Organization`, not `JobPosting`) — needs `__NEXT_DATA__` parser.
- `indeed` / `jobscout24` / `interamt` blocked; `jooble` needs a key.
- Monetization track (3-track plan) — see `docs/monetization-plan.md`; prices set, ads placement not live yet.
- CSP `'unsafe-inline'` hardening (see above).
- Feed currently ~530 jobs of MAX_FEED 3000 — headroom is fine.

## 5. File map (what matters, what is generated)

- `scraper/` — everything that produces data. `REPORT.md` = pass log (append-only). `AGENT.md` = agent instructions.
- `data/` — `jobs.json` (the feed), `scraped.json` (raw), `ledger.json` + `monetization.json` (tracks 2/3), `agent_loop.log`.
- `job/ city/ c/` — generated static pages (632 job pages as of 2026-12-18 pass 17, 1:1 with feed, sitemap-verified). **Never hand-edit; regenerated every pass.**
- `docs/` — `MAINTENANCE.md` (this), `monetization-plan.md`, `PWA-APP-STORES.md`, `zerohedge-learnings.md`, `design-mockup.html` (old landing mockup, not linked anywhere).
- `tools/generate_static.mjs` — standalone static generator (used by CI/agent flows).
- Root HTML: `index.html` (SPA shell, ~66 KB after the 2026-12-18 script extraction), `cities.html`, `for-employers.html`, `privacy.html`. Favicons/icons at root (referenced by manifest + `_headers` cache rules).
- `vendor/app.js` — all client logic (map, job board + i18n, analytics, PWA), extracted from inline `<script>` blocks 2026-12-18. Edit here, not in index.html. Cached 7d like other vendor bundles.
- `dashboard/app.js` — owner-dashboard logic, extracted 2026-12-18 (CSP pass). `dashboard/index.html` must stay script-tag-only.
- **CSP rule (18 Dec 2026):** `script-src` has no `'unsafe-inline'`. New interactive markup must use `data-*` attributes + the delegated `click` listeners in `vendor/app.js` / `vendor/nostr.js` — never `onclick=`. JSON-LD (`application/ld+json`) is CSP-exempt. `style-src` still allows `'unsafe-inline'` until markup `style=` attributes are classed (open item).

## 6. House rules

1. Never commit `scraper/keys.json`, `.git/gh_credentials`, or anything containing tokens. Before big pushes: `git grep -E "github_pat|ghp_" $(git rev-list --all)` must return nothing.
2. The loop is the source of truth for data — hand-edits to `data/jobs.json` are overwritten on the next pass.
3. `verify_feed()` failing = data problem, not a git problem. Read `loop.log`, check the source, don't bypass the gate.
4. One loop instance only (`flock` handles it); never start a second `agent.py --loop` manually.

## 7. Deploy checklist

1. `node tools/generate_static.mjs` — regenerate feed + static pages; confirm counts match `data/scraped.json`.
2. Bump `const V` in `sw.js` (currently `jobzone-v11`) whenever the app shell changes, so clients drop stale caches. `/sw.js` and `/manifest.webmanifest` ship `Cache-Control: no-cache` (see `_headers`) — do not remove.
3. `python3 -m http.server` + open `/` and confirm the job board renders and `/vendor/app.js` returns 200 (it is the only script that builds the feed UI).
4. Commit data + code separately where possible; the loop auto-commits `data:` only.
