# ZeroHedge teardown → JobZone learnings (18 Dec 2026)

Source: live HTML of https://www.zerohedge.com/ (197 KB), analysed 2026-12-18.

## What ZH actually does
- 8 ad slots per page, all static containers in the HTML flow:
  `zh-ad-slot--leaderboard-sticky`, `--native-1/2` (in-feed), `--left-one` / `--right-three` (rails), `--list-display-1`, plus `zh-sponsored-teaser` / `zh-sponsored-by` branding.
- Delivery: Google Publisher Tag + prebid header bidding. No popups/interstitials.
- Sticky = `position:sticky` (45 uses), ZERO `position:fixed` → content never covered; ad bar pushes/sticks, never overlays.
- Mobile-first: viewport meta, 12 media queries, 3 font preloads, 4 preconnects. Rails vanish on small screens; only sticky leaderboard + 2 native feed units survive.
- Ads styled like editorial cards but labelled ("sponsored-by") — dense yet non-deceptive.

## Adopt for JobZone (mobile-first, keeps "few relevant labelled ads" promise)
1. **In-feed native slots**: `<div class="ad-slot" data-slot="feed-N">` after job card #4 and #9. Static in DOM, card-styled, "Sponsored" label, reserved min-height (no CLS).
2. **Sticky mobile bottom bar**: one thin leaderboard, `position:sticky`, session-dismissible, mobile only.
3. **Right rail ≥1024px**: "Sponsored jobs" column, hidden on mobile (ZH pattern: rails are desktop-only).
4. **Hard cap: 3 slots max on mobile** (ZH runs 8 — too heavy for a job board's trust model).
5. **Lazy-render** slots via IntersectionObserver; preconnect ad domain only when a real ad network is wired.

## Do NOT copy
- Ad density (8/page), dark finance aesthetic, autoplay/rich-media slots.
