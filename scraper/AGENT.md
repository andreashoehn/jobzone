# JobZone Data Agent — operating instructions

Mission: fill `../data/scraped.json` (the live feed the app merges on load) with real,
fresh European job listings — **pilot: Berlin/DE first, then tune, then scale** — while
keeping the repo clean, auditable, and polite to source sites.

## Rules (hard)
1. **robots.txt wins.** Respect Disallow + Crawl-delay (agent enforces this in code).
   Blocked hosts are skipped, never worked around.
2. **No signups, no scraping logged-in areas, no CAPTCHA bypass, no ToS-breaking.**
   JSON-LD / embedded JSON / sitemaps / official APIs only.
3. **Honest UA** with contact email on every request: `JobZone/1.0 (+…; 4k.film@gmail.com)`.
4. **Board only — no censorship.** RU/UA/TR and all of Europe are in scope. We list jobs;
   we do not offer or advise on visas, work permits, or relocation legality.
5. **No salary fabrication.** Missing salary → `salNeg: true` ("Negotiable"), never guessed.
6. **Quality gate:** no job enters the feed without title, company, city, ≥60-char
   description, and age ≤ 180 days. Berlin filter for the pilot.
7. **Feed cap 500 jobs, prune after 30 days without re-scrape.** Every pass commits to git
   with a count in the message — git history is the audit trail.

## Commands
```bash
python3 scraper/agent.py --pass --smoke        # tiny test run (2 BA pages, 8 fetches each)
python3 scraper/agent.py --pass                # full pilot pass (~20 min)
python3 scraper/agent.py --loop 6              # run forever, every 6h (background)
python3 scraper/agent.py --pass --all-countries   # validate every country in the registry
python3 scraper/agent.py --pass --no-git --dry    # dry run, nothing written
```
Logs: console + `REPORT.md` (appended per pass) + `state.json` (per-source stats).

## Self-improvement loop (automatic)
- **Backoff:** failStreak 1→1h, 2→6h, 3→24h, 4+→72h per source; resets on success.
- **Regression alerts:** a source that previously delivered but yields 0 → flagged in REPORT.md.
- **Pattern discovery:** discovered page sizes / max result counts stored in `state.json`
  `patterns` so future passes tune themselves.
- **Progress vs quota:** `sources.json` per-country `progress` vs `quota_target` drives
  "next steps" in REPORT.md (DE pilot target: 1612).
- **Dead sources:** marked `dead`/`blocked`, skipped until `--recheck-dead` or manual fix.

## Adding a source (any country)
1. Add to `scraper/sources.json` → that country's `sources[]`:
   `{name, url, note, priority(1=core), status: "seed", scrape: yes/no, rate, api?}`.
2. If it publishes JSON-LD JobPosting or a sitemap: it works via the generic
   `scrape_ld_sitemap_filtered()` path — just register the sitemap URL.
3. If it's an API: set `"api": true`, put keys in `scraper/keys.json` (gitignored).
4. Run `--pass --smoke`, check REPORT.md, then commit.

## Keys (free, register once)
- **Adzuna:** https://developer.adzuna.com → `keys.json {"adzuna": {"id": …, "key": …}}`
- **Jooble:** https://jooble.org/api → `keys.json {"jooble": {"key": …}}`
Until then the agent logs "keys missing" and skips them — no crash.

## Tuning checkpoints (Andreas)
- After each full DE pass: review REPORT.md + feed sample. Tune: BA page count,
  jobs.de/jobmensa fetch caps, city filter breadth, category mapping (CAT_RULES).
- When DE feed ≥ ~800: expand to next DE regions (Hamburg, Munich, Cologne…)
  by adding cities to the pilot config, then scale country by country.
