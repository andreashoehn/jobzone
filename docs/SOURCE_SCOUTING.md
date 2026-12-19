# JobZone Source Scouting — 2026-12-19

Strategy (Andreas): **non-API sources first** — boards, forums, open sites. Free Adzuna
tier only (UK, 25/mo). Probes: `scraper/probe_sources.py` + `probe_sources2.py`, raw output
in `probe_out.txt` / `probe_out2.txt`. Current coverage: DE (arbeitsagentur, jobs.de,
jobmensa), UK (Adzuna 1/day), jooble (meta). Everything else in Europe = quota gaps.

## Tier 1 — verified today, integrate next

| # | Source | Country | Why | Evidence |
|---|--------|---------|-----|----------|
| 1 | **finn.no Atom feed** | NO 🇳🇴 | Norway's biggest board, **structured feed, zero scraping risk** | `https://www.finn.no/feed/job/atom.xml?rows=2000` → 200, **2000 entries in one request**, timestamps today 06:12 UTC. Verified 2026-12-19. |
| 2 | **karriere.at** | AT 🇦🇹 | Austria's leading board, robots OK | sitemap: 60k URLs (29,964 + 30,215 locs), job/category pages 200 with og:title + salary markers; no JSON-LD → HTML card parsing |
| 3 | **reed.co.uk** | UK 🇬🇧 | UK #2–3 board, robots OK, sitemap OK | index → 20 subs; 18k keyword×city job URLs; job pages 200, salary-ish markers; no JSON-LD → HTML parsing |
| 4 | **jobs.ch** | CH 🇨🇭 | Switzerland's #1 board, robots OK, 26 sitemaps | category listing pages 200 with og:title + salary markers; no JSON-LD |

## Tier 2 — promising, needs one more probe pass

| # | Source | Country | Blocker / next step |
|---|--------|---------|---------------------|
| 5 | pracuj.pl | PL 🇵🇱 | 724 city sitemap entries; pages 200 but hit language-select wall ("Wybrano język polski") — fix URL param/cookie, then re-probe |
| 6 | hellowork.com | FR 🇫🇷 | robots OK + sitemap declared; sitemap fetch 403 — try with different UA/params |
| 7 | apec.fr | FR 🇫🇷 | exec/grad roles; same 403 pattern as hellowork |
| 8 | jobs.ac.uk | UK 🇬🇧 | academia/research niche; 8,676 locs but first samples are static pages — find /job/ URLs deeper in sitemap0.xml |
| 9 | totaljobs.com | UK 🇬🇧 | robots OK but sitemap serves HTML (JS site) — search-result URL scraping, harder |

## Tier 3 — blocked or low value (skip for now)

- **indeed.nl / indeed.fr** — 146 robots disallows, 403 on sitemap (Cloudflare-class protection)
- **infojobs.it / infojobs.es** — 200-non-XML / 405, blocked
- **cv-library.co.uk, jobserve.com, steunbanen.be** — 403/404/URLError
- **eures.europa.eu** — robots+sitemap 404. *Revisit:* EURES is the official EU employment
  portal network (all EU states) and offers a **free registration API** — the one API that
  might qualify as "open", decide separately.
- **arbetsformedlingen.se** — sitemap is info pages only; but their Platsbanken API is
  free/public — same "open API" question as EURES.
- **vdab.be, nationalevacaturebank.nl, theprotocol.it** — sitemaps contain content/search
  pages, not job feeds; low yield for effort.

## Recommended integration order

1. **finn.no feed** — one `fetch → parse Atom → make_job()` function, ~2000 NO jobs per
   pass, no quota, no parsing risk. Biggest win per hour of work.
2. **karriere.at** — AT quota is currently unfilled; HTML card extraction from listing pages.
3. **reed.co.uk** — UK coverage beyond the 1 free Adzuna call/day.
4. jobs.ch — CH quota.
5. pracuj.pl after the language-wall fix.

All of the above: polite crawling (identify UA `JobZone/1.0`, robots respected, crawl-delay),
JSON-LD where available else HTML cards, dedupe via existing content_hash + URL liveness check.
