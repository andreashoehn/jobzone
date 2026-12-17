/**
 * Cloudflare Pages Function: /tiles/*
 * Proxies CARTO raster tiles with the API key injected server-side, and
 * falls back to OSM tiles whenever CARTO is unavailable:
 *   key set     → CARTO voyager/light +key  → on 401/402/403/429/error → OSM
 *   key missing → CARTO keyless light_all   → on error → OSM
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

export async function onRequest(context) {
  const { request, env } = context;
  const u = new URL(request.url);
  let p = u.pathname.replace(/^\/tiles\//, '');
  const key = env && env.CARTO_KEY ? String(env.CARTO_KEY).trim() : '';

  if (!key) {
    // no key: use the keyless CARTO style instead of 403-ing
    p = p.replace(/^rastertiles\/voyager\//, 'light_all/');
  }

  const url = CARTO_BASE + p + (key ? (p.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key) : '');
  // The CARTO key is referer-restricted to jobzone.pages.dev; server-side
  // fetches carry no referer by default, so send ours explicitly.
  const resp = await fetch(url, { headers: { 'User-Agent': UA, 'Referer': 'https://jobzone.pages.dev/' } });

  // TEMP DIAGNOSTIC: reveals whether the secret reached the Function (boolean only, never the key)
  const diag = (r) => { const hh = withCache(new Headers(r.headers)); hh.set('X-Jobzone-Key', key ? 'present' : 'missing'); return new Response(r.body, { status: r.status, headers: hh }); };

  if (resp.ok) return diag(resp);

  // CARTO quota/auth error or outage → OSM fallback (needs no key)
  const m = p.match(/(\d+)\/(\d+)\/(\d+)\.(png|jpe?g)/i);
  if (m) {
    const ext = /png/i.test(m[4]) ? 'png' : 'jpg';
    const osm = await fetch(OSM_BASE + m[1] + '/' + m[2] + '/' + m[3] + '.' + ext, { headers: { 'User-Agent': UA } });
    if (osm.ok) { const hh = withCache(new Headers()); hh.set('X-Jobzone-Key', key ? 'present' : 'missing'); hh.set('X-Jobzone-Fallback', 'osm'); return new Response(osm.body, { status: 200, headers: hh }); }
  }

  // last resort: pass CARTO's error through unchanged
  const hh2 = withCache(new Headers(resp.headers)); hh2.set('X-Jobzone-Key', key ? 'present' : 'missing');
  return new Response(resp.body, { status: resp.status, headers: hh2 });
}
