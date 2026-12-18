# JobZone → App stores

Status: 18 Dec 2026 — **PWA ready** (manifest + service worker + install UX). The site
is installable today on Android (Chrome/Edge: native install prompt), iOS (Safari:
Add to Home Screen) and desktop (Chrome/Edge address-bar install). No store needed
for that path — it covers ~all "download the app" usage for a first launch.

## What the PWA provides
- `manifest.webmanifest` — name, icons (192/512/maskable), standalone display, theme color
- `sw.js` — offline app shell (network-first navigation, cache-first statics, never touches API/relay traffic)
- "📱 App" button in the tab row → install modal with per-platform instructions + native prompt on Android/desktop
- `privacy.html` — required by both stores
- Icons: favicon set + `icon-maskable-512.png` (generated, brand gradient, safe-zone compliant)

## Path A — Google Play (real listing, Android)
Trusted Web Activity (TWA) wraps the PWA — no code rewrite:
1. Google Play Console: **$25 one-time** (andreashoehn account or company later)
2. `npx @bubblewrap/cli init` → manifest points to https://jobzone.pages.dev/manifest.webmanifest
3. Signing key (keep safe!), fill store listing: privacy policy = /privacy.html ✓, screenshots, icon 512 ✓
4. `bubblewrap build` → AAB → upload. Play review ~days–weeks.
Prerequisite for review: site fully functional (not sandbox), privacy policy ✓.

## Path B — Apple App Store (real listing, iOS)
Capacitor wrap of the same codebase:
1. Apple Developer Program: **$99/year** (personal account OK initially)
2. `npm i @capacitor/core @capacitor/cli && npx cap init` → webDir = repo root
3. Needs **Xcode on macOS** to build/upload (or a CI Mac runner — GitHub Actions macOS runners work)
4. Store listing: privacy policy URL ✓, screenshots per size, no sandbox/demo content
iOS note: even without the App Store listing, the PWA installs via Share → Add to Home Screen
(fullscreen standalone via apple-mobile-web-app-capable ✓).

## Path C — stay PWA-only (recommended for launch)
Free, instant updates (no review delays), installable everywhere. Revisit A/B when:
- payments go live for real (store policies on digital goods — Play requires billing for in-app
  purchases of digital features; featured-slot ads are B2B, likely fine, but get legal review)
- user base justifies $25 + $99/yr + review cycles

## Store-readiness checklist
- [x] HTTPS (Cloudflare Pages)
- [x] Manifest + icons incl. maskable
- [x] Service worker / offline shell
- [x] Privacy policy page
- [ ] Real (non-sandbox) data layer — relay sync live
- [ ] Play Console account + signing key (Path A)
- [ ] Apple Developer + Mac/CI (Path B)
- [ ] Screenshots (mobile 1080×1920+, desktop) — capture once features are stable
