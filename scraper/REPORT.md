# JobZone scraper report

Agent runs, appended pass by pass.
Sources: `sources.json` · State: `state.json` · Feed: `../data/scraped.json`

## Pass 1 — 2026-12-18T10:32:07+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | interamt.de (DE) | dead |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| validate | stepstone.de (DE) | ok |
| validate | indeed.de (DE) | dead |
| validate | jobscout24.de (DE) | dead |
| validate | adzuna (DE) | dead |
| validate | jooble (DE) | dead |
| scrape BA | Berlin, 2 pages, 48 kept | ok |
| scrape jobs.de | 0 kept | ok |
| scrape jobmensa.de | 0 kept | ok |
| merge | +47 new, 1 updated | 47 in feed |

**Feed:** 47 jobs live · by country: {"DE": 47}

**Next steps:**
- DE feed 47/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, indeed.de, jobscout24.de, adzuna, jooble

## Pass 3 — 2026-12-18T10:53:40+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| validate | stepstone.de (DE) | ok |
| scrape BA | Berlin, 12 pages, 260 kept | ok |
| scrape jobs.de | 0 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| merge | +261 new, 58 updated | 308 in feed |

**Feed:** 308 jobs live · by country: {"DE": 308}

**Next steps:**
- DE feed 308/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, indeed.de, jobscout24.de, adzuna, jooble

## Pass 4 — 2026-12-18T11:08:21+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| validate | stepstone.de (DE) | ok |
| scrape BA | Berlin, 12 pages, 264 kept | ok |
| scrape jobs.de | 0 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 49 kept | ok (2 calls used, query: handwerk) |
| merge | +61 new, 311 updated | 369 in feed |

**Feed:** 369 jobs live · by country: {"DE": 369}

**Next steps:**
- DE feed 369/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna budget: 2/20 calls used (hard limit 25 — overage is BILLABLE; only Andreas may raise the cap).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, indeed.de, jobscout24.de, jooble

## Pass 5 — 2026-12-18T11:31:48+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Berlin, 12 pages, 263 kept | ok |
| scrape jobs.de | 0 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 0 kept | keys-missing |
| merge | +4 new, 318 updated | 373 in feed |

**Feed:** 373 jobs live · by country: {"DE": 373}

**Warnings:**
- Adzuna key missing → scraper/keys.json

**Next steps:**
- DE feed 373/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie

## Pass 8 — 2026-12-18T11:47:23+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Berlin, 12 pages, 262 kept | ok |
| scrape jobs.de | 0 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 50 kept | ok (3 calls used, query: lager logistik) |
| merge | +50 new, 321 updated | 423 in feed |

**Feed:** 423 jobs live · by country: {"DE": 423}

**Next steps:**
- DE feed 423/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna budget: 3/20 calls used (hard limit 25 — overage is BILLABLE; only Andreas may raise the cap).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie

## Pass 10 — 2026-12-18T12:20:05+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Berlin, 12 pages, 262 kept | ok |
| scrape jobs.de | 0 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 0 kept | ok (4 calls used, query: kueche gastronomie) |
| merge | +0 new, 321 updated | 423 in feed |

**Feed:** 423 jobs live · by country: {"DE": 423}

**Next steps:**
- DE feed 423/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna budget: 4/20 calls used (hard limit 25 — overage is BILLABLE; only Andreas may raise the cap).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie

## Pass 11 — 2026-12-18T12:23:16+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Berlin, 2 pages, 46 kept | ok |
| scrape jobs.de | 0 kept | ok |
| scrape jobmensa.de | 0 kept | ok |
| scrape adzuna | 50 kept | ok (5 calls used, us: nurse care) |
| merge | +51 new, 45 updated | 474 in feed |

**Feed:** 474 jobs live · by country: {"us": 50, "DE": 424}

**Next steps:**
- DE feed 424/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna budget: 5/20 calls used (hard limit 25 — overage is BILLABLE; only Andreas may raise the cap).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie

## Pass 13 — 2026-12-18T12:29:21+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| scrape BA | Köln, 2 pages, 0 kept | ok |
| scrape jobs.de | 0 kept | ok |
| scrape jobmensa.de | 0 kept | ok |
| scrape adzuna | 50 kept | ok (6 calls used, nl: verpleegkundige) |
| merge | +47 new, 3 updated | 521 in feed |

**Feed:** 521 jobs live · by country: {"nl": 47, "us": 50, "DE": 424}

**Warnings:**
- BA regression: 0 jobs this pass.

**Next steps:**
- DE feed 424/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna budget: 6/20 calls used (hard limit 25 — overage is BILLABLE; only Andreas may raise the cap).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie

## Pass 15 — 2026-12-18T13:42:46+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Hamburg, 2 pages, 0 kept | ok |
| scrape jobs.de | 6 kept | ok |
| scrape jobmensa.de | 0 kept | ok |
| scrape adzuna | 0 kept | keys-missing |
| merge | +6 new, 0 updated | 527 in feed |

**Feed:** 527 jobs live · by country: {"DE": 430, "nl": 47, "us": 50}

**Warnings:**
- BA regression: 0 jobs this pass.
- Adzuna key missing → scraper/keys.json

**Next steps:**
- DE feed 430/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie

## Pass 17 — 2026-12-18T13:58:18+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Frankfurt am Main, 12 pages, 2 kept | ok |
| scrape jobs.de | 60 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 49 kept | ok (7 calls used, it: infermiere) |
| merge | +105 new, 65 updated | 632 in feed |

**Feed:** 632 jobs live · by country: {"it": 49, "DE": 486, "nl": 47, "us": 50}

**Next steps:**
- DE feed 486/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna budget: 7/20 calls used (hard limit 25 — overage is BILLABLE; only Andreas may raise the cap).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie

## Pass 19 — 2026-12-18T19:07:50+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Stuttgart, 12 pages, 258 kept | ok |
| scrape jobs.de | 60 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 50 kept | ok (1 calls used, de: pflegerin pflege) |
| merge | +354 new, 73 updated | 986 in feed |

**Feed:** 986 jobs live · by country: {"de": 50, "DE": 790, "it": 49, "nl": 47, "us": 50}

**Next steps:**
- DE feed 790/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna budget: 1/20 calls used (hard limit 25 — overage is BILLABLE; only Andreas may raise the cap).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie

## Pass 20 — 2026-12-18T19:24:21+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Düsseldorf, 2 pages, 46 kept | ok |
| scrape jobs.de | 7 kept | ok |
| scrape jobmensa.de | 0 kept | ok |
| scrape adzuna | 0 kept | keys-missing |
| merge | +53 new, 0 updated | 1039 in feed |

**Feed:** 1039 jobs live · by country: {"DE": 843, "de": 50, "it": 49, "nl": 47, "us": 50}

**Warnings:**
- Adzuna key missing → scraper/keys.json

**Next steps:**
- DE feed 843/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie

## Pass 21 — 2026-12-18T19:42:50+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Leipzig, 12 pages, 240 kept | ok |
| scrape jobs.de | 60 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 0 kept | keys-missing |
| merge | +297 new, 62 updated | 1336 in feed |

**Feed:** 1336 jobs live · by country: {"DE": 1140, "de": 50, "it": 49, "nl": 47, "us": 50}

**Warnings:**
- Adzuna key missing → scraper/keys.json

**Next steps:**
- DE feed 1140/1612 — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).
- Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie

## Pass 22 — 2026-12-18T23:51:08+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Dortmund, 12 pages, 232 kept | ok |
| scrape jobs.de | 60 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 0 kept | keys-missing |
| merge | +283 new, 68 updated | 1619 in feed |

**Feed:** 1619 jobs live · by country: {"DE": 1423, "de": 50, "it": 49, "nl": 47, "us": 50}

**Warnings:**
- Adzuna key missing → scraper/keys.json

**Next steps:**
- Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie

## Pass 23 — 2026-12-19T05:12:21+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Essen, 12 pages, 232 kept | ok |
| scrape jobs.de | 60 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 0 kept | keys-missing |
| merge | +269 new, 82 updated | 1888 in feed |

**Feed:** 1888 jobs live · by country: {"DE": 1692, "de": 50, "it": 49, "nl": 47, "us": 50}

**Warnings:**
- Adzuna key missing → scraper/keys.json

**Next steps:**
- Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie
- DE quota reached — move pilot to next country (AT or NL) or tune filters.

## Pass 25 — 2026-12-19T06:47:43+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Bremen, 12 pages, 227 kept | ok |
| scrape jobs.de | 60 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 21 kept | ok (1 calls used, de: pflegerin pflege) |
| merge | +298 new, 69 updated | 2186 in feed |
| d1 | upserted 367 jobs | mirror |
| verify | 40 checked: 40 ok / 0 dead-hits / 0 errors | 0 marked dead, 0 deleted |

**Feed:** 2186 jobs live · by country: {"de": 69, "DE": 1971, "it": 49, "nl": 47, "us": 50}

**Next steps:**
- Adzuna budget: 1/20 calls used (hard limit 25 — overage is BILLABLE; only Andreas may raise the cap).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie
- DE quota reached — move pilot to next country (AT or NL) or tune filters.

## Pass 29 — 2026-12-19T10:57:18+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Duisburg, 2 pages, 41 kept | ok |
| scrape jobs.de | 7 kept | ok |
| scrape jobmensa.de | 0 kept | ok |
| scrape adzuna | 0 kept | keys-missing |
| scrape finn.no | 0 kept | ok: 0 ads fetched, 0 known skipped, 2000 entries in feed |
| scrape karriere.at | 0 kept | ok: 8 new ids of 12694 in sitemap |
| merge | +47 new, 1 updated | 2233 in feed |

**Feed:** 2233 jobs live · by country: {"DE": 2018, "de": 69, "it": 49, "nl": 47, "us": 50}

**Warnings:**
- Adzuna key missing → scraper/keys.json
- D1 write-through failed: D1 credentials missing: set CF_API_TOKEN / CF_ACCOUNT_ID / D1_DATABASE_ID or create scraper/cf.json {api_token, account_id, database_id}
- D1 verify failed: D1 credentials missing: set CF_API_TOKEN / CF_ACCOUNT_ID / D1_DATABASE_ID or create scraper/cf.json {api_token, account_id, database_id}

**Next steps:**
- Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie
- DE quota reached — move pilot to next country (AT or NL) or tune filters.

## Pass 30 — 2026-12-19T11:01:26+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Bochum, 2 pages, 46 kept | ok |
| scrape jobs.de | 7 kept | ok |
| scrape jobmensa.de | 0 kept | ok |
| scrape adzuna | 0 kept | keys-missing |
| scrape finn.no | 0 kept | ok: 0 ads fetched, 0 known skipped, 2000 entries in feed |
| scrape karriere.at | 0 kept | ok: 8 new ids of 12694 in sitemap |
| merge | +52 new, 1 updated | 2285 in feed |

**Feed:** 2285 jobs live · by country: {"DE": 2070, "de": 69, "it": 49, "nl": 47, "us": 50}

**Warnings:**
- Adzuna key missing → scraper/keys.json
- D1 write-through failed: D1 credentials missing: set CF_API_TOKEN / CF_ACCOUNT_ID / D1_DATABASE_ID or create scraper/cf.json {api_token, account_id, database_id}
- D1 verify failed: D1 credentials missing: set CF_API_TOKEN / CF_ACCOUNT_ID / D1_DATABASE_ID or create scraper/cf.json {api_token, account_id, database_id}

**Next steps:**
- Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie
- DE quota reached — move pilot to next country (AT or NL) or tune filters.

## Pass 31 — 2026-12-19T11:21:55+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Wuppertal, 12 pages, 254 kept | ok |
| scrape jobs.de | 60 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 0 kept | keys-missing |
| scrape finn.no | 66 kept | ok: 100 ads fetched, 0 known skipped, 2000 entries in feed |
| scrape karriere.at | 60 kept | ok: 60 new ids of 12694 in sitemap |
| merge | +436 new, 63 updated | 2721 in feed |

**Feed:** 2721 jobs live · by country: {"AT": 60, "NO": 66, "DE": 2380, "de": 69, "it": 49, "nl": 47, "us": 50}

**Warnings:**
- Adzuna key missing → scraper/keys.json
- D1 write-through failed: D1 credentials missing: set CF_API_TOKEN / CF_ACCOUNT_ID / D1_DATABASE_ID or create scraper/cf.json {api_token, account_id, database_id}
- D1 verify failed: D1 credentials missing: set CF_API_TOKEN / CF_ACCOUNT_ID / D1_DATABASE_ID or create scraper/cf.json {api_token, account_id, database_id}

**Next steps:**
- Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie
- DE quota reached — move pilot to next country (AT or NL) or tune filters.

## Pass 32 — 2026-12-19T11:26:58+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Bielefeld, 2 pages, 36 kept | ok |
| scrape jobs.de | 7 kept | ok |
| scrape jobmensa.de | 0 kept | ok |
| scrape adzuna | 0 kept | keys-missing |
| scrape finn.no | 0 kept | ok: 0 ads fetched, 0 known skipped, 2000 entries in feed |
| scrape karriere.at | 0 kept | ok: 0 new ids of 12694 in sitemap |
| scrape cleanjobdata | 0 kept | keys-missing |
| merge | +42 new, 1 updated | 2763 in feed |

**Feed:** 2763 jobs live · by country: {"DE": 2422, "AT": 60, "NO": 66, "de": 69, "it": 49, "nl": 47, "us": 50}

**Warnings:**
- Adzuna key missing → scraper/keys.json
- CleanJobData key missing → secret CLEANJOBDATA_API_KEY or scraper/keys.json
- D1 write-through failed: D1 credentials missing: set CF_API_TOKEN / CF_ACCOUNT_ID / D1_DATABASE_ID or create scraper/cf.json {api_token, account_id, database_id}
- D1 verify failed: D1 credentials missing: set CF_API_TOKEN / CF_ACCOUNT_ID / D1_DATABASE_ID or create scraper/cf.json {api_token, account_id, database_id}

**Next steps:**
- Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie
- DE quota reached — move pilot to next country (AT or NL) or tune filters.

## Pass 33 — 2026-12-19T14:28:32+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Bonn, 12 pages, 239 kept | ok |
| scrape jobs.de | 60 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 0 kept | adzuna throttled: last call 7.6h ago < 23h gap (keeps 25/month quota alive all month) |
| scrape finn.no | 49 kept | ok: 100 ads fetched, 66 known skipped, 2000 entries in feed |
| scrape karriere.at | 0 kept | ok: 0 new ids of 12694 in sitemap |
| scrape cleanjobdata | 87 kept | ok (5 calls today, window 168h, 5 pages) |
| merge | +420 new, 74 updated | 3000 in feed |

**Feed:** 3000 jobs live · by country: {"DE": 2610, "NO": 115, "AT": 60, "de": 69, "it": 49, "nl": 47, "us": 50}

**Warnings:**
- D1 write-through failed: D1 credentials missing: set CF_API_TOKEN / CF_ACCOUNT_ID / D1_DATABASE_ID or create scraper/cf.json {api_token, account_id, database_id}
- D1 verify failed: D1 credentials missing: set CF_API_TOKEN / CF_ACCOUNT_ID / D1_DATABASE_ID or create scraper/cf.json {api_token, account_id, database_id}

**Next steps:**
- Adzuna budget: 10/20 calls used this MONTH (test plan: 5/min, 25/day, 25/month — overage is BILLABLE; Andreas raises the cap or activates a paid plan).
- Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie
- DE quota reached — move pilot to next country (AT or NL) or tune filters.

## Pass 34 — 2026-12-19T17:35:45+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Münster, 2 pages, 39 kept | ok |
| scrape jobs.de | 7 kept | ok |
| scrape jobmensa.de | 0 kept | ok |
| scrape adzuna | 0 kept | adzuna throttled: last call 10.8h ago < 23h gap (keeps 25/month quota alive all month) |
| scrape jooble | 91 kept | ok: Barcelona (ES), call 5 lifetime |
| scrape finn.no | 0 kept | ok: 0 ads fetched, 0 known skipped, 2000 entries in feed |
| scrape karriere.at | 0 kept | ok: 0 new ids of 12694 in sitemap |
| scrape cleanjobdata | 0 kept | ok (5 calls today, window 5h, 0 pages) |
| merge | +126 new, 11 updated | 3126 in feed |
| d1 | upserted 137 jobs | mirror |
| d1-reconcile | 0 missing refilled (mirror 3309, feed 3126) | 183 stale rows in mirror, left in place |
| verify | 40 checked: 0 ok / 0 dead-hits / 40 errors | 0 marked dead, 0 deleted |
| static | generate_static.mjs | regenerated |

**Feed:** 3126 jobs live · by country: {"ES": 91, "DE": 2714, "NO": 115, "AT": 60, "IT": 49, "NL": 47, "US": 50}

**Next steps:**
- Adzuna budget: 10/20 calls used this MONTH (test plan: 5/min, 25/day, 25/month — overage is BILLABLE; Andreas raises the cap or activates a paid plan).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie
- DE quota reached — move pilot to next country (AT or NL) or tune filters.

## Pass 35 — 2026-12-19T19:33:46+00:00

| step | detail | result |
|---|---|---|
| validate | jobs.de (DE) | ok |
| validate | jobmensa.de (DE) | ok |
| validate | arbeitsagentur.de (DE) | ok |
| scrape BA | Karlsruhe, 12 pages, 233 kept | ok |
| scrape jobs.de | 59 kept | ok |
| scrape jobmensa.de | 59 kept | ok |
| scrape adzuna | 0 kept | adzuna throttled: last call 12.7h ago < 23h gap (keeps 25/month quota alive all month) |
| scrape jooble | 100 kept | ok: Valencia (ES), call 6 lifetime |
| scrape finn.no | 1 kept | ok: 46 ads fetched, 69 known skipped, 2000 entries in feed |
| scrape karriere.at | 0 kept | ok: 0 new ids of 12694 in sitemap |
| scrape cleanjobdata | 0 kept | ok (5 calls today, window 3h, 0 pages) |
| merge | +375 new, 77 updated | 3833 in feed |
| d1 | upserted 452 jobs | mirror |
| d1-reconcile | 0 missing refilled (mirror 4016, feed 3833) | 183 stale rows in mirror, left in place |
| verify | 40 checked: 1 ok / 0 dead-hits / 39 errors | 0 marked dead, 0 deleted |
| static | generate_static.mjs | regenerated |

**Feed:** 3833 jobs live · by country: {"NO": 145, "ES": 276, "DE": 3206, "AT": 60, "IT": 49, "NL": 47, "US": 50}

**Next steps:**
- Adzuna budget: 10/20 calls used this MONTH (test plan: 5/min, 25/day, 25/month — overage is BILLABLE; Andreas raises the cap or activates a paid plan).
- Dead sources (verify manually, maybe fix URL): interamt.de, stepstone.de, indeed.de, jobscout24.de, jooble, indeed.fr, indeed.co.uk, indeed.it, indeed.es, indeed.nl, indeed.be, indeed.se, indeed.pt, indeed.ie
- DE quota reached — move pilot to next country (AT or NL) or tune filters.
