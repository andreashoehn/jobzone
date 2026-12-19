# JobZone — Product Vision (living doc)

_Last updated: 2026-12-19, design session with Andreas. Decisions vs open questions separated below._

## Confirmed decisions (Andreas)

- **Tier model:** Free = weekly digest + map (acquisition). Paid €2/mo = instant push (Web Push + ICS), application tracker, one-tap apply, unlimited saved searches.
- **Share button + referral loop** with tiered rewards: friend creates account → reward; friend subscribes → better reward.
- **Reward philosophy:** "Reward systems are addictive, hooks are good, if designed playful but still honest within this serious topic."
- **Delivery channels:** ICS/RSS + shareable digest page first (covers all devices incl. iOS Safari), Web Push second (PWA already installable: manifest + sw.js). Email stays as paid/fallback channel.

## Design principles — "playful but honest" hooks

1. Reward **effort, never outcomes** (badges for applications sent; never promise interviews/offers).
2. **No guilt or fake urgency** (no streak-death, no countdown lies).
3. **Rewards fund themselves** from new revenue — never cash payouts pre-revenue (free-tier-until-income rule).
4. **Humor in copy, seriousness in data.**
5. Rewards include **things that help the hunt** (salary report, CV/interview checklists), not just discounts.

## Share & referral design

- One attribution mechanism (`?ref=CODE`, codes stored in KV/D1), two flows:
  1. **Job share:** "Share this job" on every job card/page → native share sheet (Web Share API; WhatsApp/Telegram are the EU's apps; copy-link fallback). Pre-filled: title, city, salary, link. **The friend lands on a real job and instantly understands the value** — job listings are the most shareable asset (people share jobs more readily than the app itself) → the primary acquisition engine. *(Confirmed by Andreas, 2026-12-19.)*
  2. **App referral:** "Tell a friend" → friend lands with a gift (bilateral reward makes sharing feel generous, not extractive).
- **Reward tiers:**
  - Friend creates account (email-verified) → referrer: 1 week premium; friend: welcome gift 1 week premium.
  - Friend subscribes (payment confirmed) → both +1 month free, funded by friend's €2 (≈€2 cost vs ≈€24/yr LTV).
  - Cap: max 3 free months per user per year.
- **Anti-abuse:** rewards trigger on verification + payment, not clicks; rate limiting; soft self-referral checks.

## Tone examples

- Badge: "10 applications sent — momentum builder" (effort-based ✓)
- Fact nudge: "Applications sent within 24h of posting get seen ~3× more" (honest + actionable ✓)
- Referral copy: "Good things come in pairs — bring a friend, you both get a month free."
- Never: "You'll get an interview!" (uncontrollable outcome ✗)

## Product loop (the hook)

Trigger (push/ICS: new matches) → Action (daily 5-min digest, top-5 + one-tap apply) → Reward (visible pipeline: Applied → Interview → Offer; effort badges) → Investment (saved searches, history accumulate → switching cost). PWA install = home-screen retention surface.

**Graceful ending (trust play):** "pause" instead of cancel; auto-suspend billing after 30 days inactive ("congrats, we stopped charging you"); win-back at 90 days. Churn-on-success is a feature; leave users trusting us → referrals.

## Open questions

- Cap/abuse tolerance details; whether referred gift = premium time or practical content.
- Stripe integration (existing booking wiring) for reward credits.
- Build order confirmation: A (ICS/RSS + digest page) → B (Web Push) → referral loop.
- Free-tier vs €2 flat packaging (currently: free = digest+map, paid = everything else).

## Build notes (what exists)

- PWA installable (manifest.webmanifest + sw.js v35, app-shell cache; /api/ + /tiles/ bypass SW).
- Email subs: €2/mo weekly digest, KV `SUBS`, weekly GH Action reads list (`functions/api/subscribe.js`).
- Data: D1 (jobs), hourly distributed scraping, Pages Functions, CARTO voyager tiles live.
- Web Push feasibility verified 2026-12-19: Referer preserved by Pages runtime; CF secret edits need a deploy to take effect; VAPID + `web-push` lib runs on Workers (free tier). Coverage: Android Chrome ✅, desktop ✅, iOS 16.4+ via Add-to-Home-Screen, macOS Safari ❌ (ICS covers the gap).
