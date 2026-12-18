/**
 * Cloudflare Pages Function: /tiles/*
 * Proxies CARTO raster tiles with the API key injected server-side, and
 * falls back to OSM tiles whenever CARTO is unavailable:
 *   key set     → CARTO voyager/light +key  → on error → OSM
 *   key missing → OSM direct (CARTO now returns 200 + "API KEY REQUIRED"
 *                 placeholder tiles for keyless requests, so the old
 *                 keyless light_all path just painted error tiles)
 * Set the key: jobzone → Settings → Variables and secrets → CARTO_KEY (encrypted).
 */
const CARTO_BASE = 'https://basemaps.cartocdn.com/';
const OSM_BASE = 'https://tile.openstreetmap.org/';
const UA = 'jobzone/1.0 (https://jobzone.pages.dev)';

const withCache = (h) => {
  h.set('Cache-Control', 'public, max-age=86400, s-maxage=604800');
  h.set('Access-Control-Allow-Origin', '*');
  return h;
};

const TILE_RE = /(\d+)\/(\d+)\/(\d+)\.(png|jpe?g)$/i;

// OSM needs no key; sends our UA per OSM tile policy. Returns null if the
// path isn't a z/x/y.png tile or OSM itself fails.
async function serveOsm(p) {
  const m = p.match(TILE_RE);
  if (!m) return null;
  const ext = /png/i.test(m[4]) ? 'png' : 'jpg';
  const osm = await fetch(OSM_BASE + m[1] + '/' + m[2] + '/' + m[3] + '.' + ext, { headers: { 'User-Agent': UA } });
  if (!osm.ok) return null;
  const hh = withCache(new Headers());
  hh.set('X-Jobzone-Fallback', 'osm');
  return new Response(osm.body, { status: 200, headers: hh });
}

export async function onRequest(context) {
  const { request, env } = context;
  const u = new URL(request.url);
  const p = u.pathname.replace(/^\/tiles\//, '');
  const key = env && env.CARTO_KEY ? String(env.CARTO_KEY).trim() : '';

  if (!key) {
    // No key → OSM direct. CARTO's keyless style now answers with 200 +
    // "API KEY REQUIRED" error tiles, which would slip past every status
    // check below. Don't ask, serve OSM.
    const osm = await serveOsm(p);
    if (osm) return osm;
  } else {
    const url = CARTO_BASE + p + (p.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key);
    // The CARTO key is referer-restricted to jobzone.pages.dev; server-side
    // fetches carry no referer by default, so send ours explicitly.
    const resp = await fetch(url, { headers: { 'User-Agent': UA, 'Referer': 'https://jobzone.pages.dev/' } });

    if (resp.ok) return new Response(resp.body, { status: resp.status, headers: withCache(new Headers(resp.headers)) });

    // CARTO quota/auth error or outage → OSM fallback (needs no key)
    const osm = await serveOsm(p);
    if (osm) return osm;

    // last resort: pass CARTO's error through unchanged
    return new Response(resp.body, { status: resp.status, headers: withCache(new Headers(resp.headers)) });
  }

  // non-tile path (or OSM failure) → let CARTO answer as before
  const resp = await fetch(CARTO_BASE + p, { headers: { 'User-Agent': UA, 'Referer': 'https://jobzone.pages.dev/' } });
  return new Response(resp.body, { status: resp.status, headers: withCache(new Headers(resp.headers)) });
}
