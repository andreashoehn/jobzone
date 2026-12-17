# JobZone — sandbox build (jobzone.pages.dev)

Free local job board: verified employers, transparent salaries, auto-translation, live job map.
Free for job seekers; revenue = featured ad slots only (from EUR 29/week, max 3 labeled/page).

## Layout
- `index.html` — SPA app + static SEO sections (crawlable without JS) + local analytics (localStorage `jz_events`)
- `job/*.html` (60) — static job detail pages, schema.org JobPosting + BreadcrumbList
- `city/*.html` (28), `c/*.html` (10), `cities.html` — landing pages, ItemList JSON-LD
- `data/jobs.json` — full catalog for machines (each entry has a stable `url`)
- `data/ledger.json` — banner inventory + transactions (committed source of truth)
- `dashboard/` — owner dashboard (noindex, unlinked): KPIs, slot inventory, transactions + CSV export, quick sale record (localStorage overlay), job market stats, local activity
- `for-employers.html` — advertiser page; `llms.txt` + `llms-full.txt` — agent docs; `sitemap.xml`; `robots.txt` (AI agents explicitly allowed)

## Rebuild static pages after data changes
    node tools/generate_static.mjs
(rewrites data/jobs.json, job/, city/, c/, cities.html, sitemap.xml, llms-full.txt from the seedJobs in index.html)

## Recording banner sales
1. Chat: tell the agent "sold feat-berlin-1 to X for EUR 116, 4 weeks from DATE" → agent edits `data/ledger.json` and commits.
2. Or: dashboard → "Recent sales" form → Export merged JSON → send to agent to commit.
Before launch: move `/dashboard/` behind auth and put `data/ledger.json` behind it too.

## SEO status
Indexable: home (FAQPage/Organization/WebSite/JobBoard), 60 job pages, 28 city, 10 category, cities, for-employers.
Submit sitemap to Search Console + Bing Webmaster after deploy. Add real domain when it exists (replace jobzone.pages.dev).
