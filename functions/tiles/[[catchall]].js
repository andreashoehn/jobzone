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

// C1: nosniff on every response — Pages Functions bypass _headers.
const withCache = (h) => {
  h.set('Cache-Control', 'public, max-age=86400, s-maxage=604800');
  h.set('Access-Control-Allow-Origin', '*');
  h.set('X-Content-Type-Options', 'nosniff');
  return h;
};

// C1: strict tile allowlist — path must be exactly z/x/y.(png|jpg|jpeg) with
// in-range coordinates. Anything else 404s instead of being proxied (the old
// code forwarded arbitrary suffixes to CARTO with the key attached).
const TILE_RE = /^(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.(png|jpe?g)$/i;
const MAX_Z = 19;
function parseTile(p) {
  const m = p.match(TILE_RE);
  if (!m) return null;
  const z = +m[1], x = +m[2], y = +m[3];
  if (z > MAX_Z) return null;
  const n = 2 ** z;
  if (x >= n || y >= n) return null;
  return { z, x, y, ext: /png/i.test(m[4]) ? 'png' : 'jpg' };
}

const notFound = () => new Response('not a tile', { status: 404, headers: withCache(new Headers({ 'content-type': 'text/plain; charset=utf-8' })) });

// OSM needs no key; sends our UA per OSM tile policy. Returns null if the
// path isn't a z/x/y.png tile or OSM itself fails.
async function serveOsm(t) {
  const osm = await fetch(OSM_BASE + t.z + '/' + t.x + '/' + t.y + '.' + t.ext, { headers: { 'User-Agent': UA } });
  if (!osm.ok) return null;
  const hh = withCache(new Headers());
  // C1: OSM fetch headers can lack a usable content-type; set it explicitly.
  hh.set('Content-Type', t.ext === 'png' ? 'image/png' : 'image/jpeg');
  hh.set('X-Jobzone-Fallback', 'osm');
  return new Response(osm.body, { status: 200, headers: hh });
}

export async function onRequest(context) {
  const { request, env } = context;
  const u = new URL(request.url);
  // C1: only the tile path is ever proxied; query strings are ignored.
  const t = parseTile(u.pathname.replace(/^\/tiles\//, ''));
  if (!t) return notFound();
  const key = env && env.CARTO_KEY ? String(env.CARTO_KEY).trim() : '';

  if (!key) {
    // No key → OSM direct. CARTO's keyless style now answers with 200 +
    // "API KEY REQUIRED" error tiles, which would slip past every status
    // check below. Don't ask, serve OSM.
    const osm = await serveOsm(t);
    if (osm) return osm;
    return notFound();
  }

  const url = CARTO_BASE + t.z + '/' + t.x + '/' + t.y + '.' + t.ext + '?key=' + encodeURIComponent(key);
  // The CARTO key is referer-restricted to jobzone.pages.dev; server-side
  // fetches carry no referer by default, so send ours explicitly.
  const resp = await fetch(url, { headers: { 'User-Agent': UA, 'Referer': 'https://jobzone.pages.dev/' } });

  if (resp.ok) {
    const hh = withCache(new Headers(resp.headers));
    // C1: guarantee a raster content-type even if upstream omits it.
    if (!hh.get('content-type')) hh.set('Content-Type', t.ext === 'png' ? 'image/png' : 'image/jpeg');
    return new Response(resp.body, { status: resp.status, headers: hh });
  }

  // CARTO quota/auth error or outage → OSM fallback (needs no key)
  const osm = await serveOsm(t);
  if (osm) return osm;

  // C1: no pass-through of arbitrary upstream error bodies — minimal 502.
  return new Response('tile upstream error', { status: 502, headers: withCache(new Headers({ 'content-type': 'text/plain; charset=utf-8' })) });
}
