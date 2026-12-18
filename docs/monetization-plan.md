# JobZone monetization - 3-track plan (approved 2026-12-18)

## Pricing (deliberately lower than market)
| Product | JobZone | Typical market |
|---|---|---|
| Featured slot (top of feed, FEATURED badge) | €19/week | €100-400 per placement (StepStone/Indeed premium) |
| 4-week block | €59 | - |
| City exclusivity (one employer per city) | €79/week | - |

Config: data/ledger.json · Page: /for-employers · Schema.org Offer updated.

## Track 1 - Traffic engine (mostly live)
Done: JobPosting JSON-LD on every /job/* · city pages · sitemap · llms.txt/llms-full.txt · feed counter.
Todo: GA4 measurement ID -> data/monetization.json analytics.ga4 (then injected by generator).

## Track 2 - Self-serve promotion (built, awaiting Stripe)
Done: /for-employers page · slot ledger · promoted flag renders FEATURED badge + top-of-feed in app.
Todo: 3 Stripe payment links -> data/monetization.json stripe.* (featuredWeekLink, blockLink, cityExclusiveLink).
Flow: employer pays via link -> sends job text + city -> slot activated, badge live within the hour.

## Track 3 - Programmatic ads at ~5k sessions/month
Todo: AdSense approval -> set adsense.client + enabled:true in monetization.json (generator injects snippet + consent mode when on).
Journey/Mediavine: apply once analytics shows ~5k sessions/month (journey.status).

## Ops
- Manual test run: dashboard button -> POST /api/run -> GitHub Actions "Manual scrape test" -> commits data.
- Cloudflare Pages secrets to set once: GH_TOKEN (fine-grained PAT: contents+actions write, repo jobzone), RUN_KEY (any long random string; used by the dashboard button).
