/**
 * Cloudflare Pages Function: /tiles/*
 * Proxies CARTO raster tiles and injects the API key server-side,
 * so the key never appears in client code.
 *
 * Set the key in the dashboard:
 *   jobzone project → Settings → Environment variables → CARTO_KEY
 * If the variable is missing, requests degrade gracefully to the
 * keyless light_all style instead of 403-ing.
 */
const BASE = 'https://basemaps.cartocdn.com/';

export async function onRequest(context) {
  const { request, env } = context;
  const u = new URL(request.url);
  let p = u.pathname.replace(/^\/tiles\//, '');
  const key = env && env.CARTO_KEY ? String(env.CARTO_KEY).trim() : '';

  if (key) {
    p += (p.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key);
  } else {
    // graceful degradation: voyager → keyless light_all equivalent
    p = p.replace(/^rastertiles\/voyager\//, 'light_all/');
  }

  const resp = await fetch(BASE + p, {
    headers: { 'User-Agent': 'jobzone/1.0 (https://jobzone.pages.dev)' }
  });
  const h = new Headers(resp.headers);
  h.set('Cache-Control', 'public, max-age=86400, s-maxage=604800');
  h.set('Access-Control-Allow-Origin', '*');
  return new Response(resp.body, { status: resp.status, headers: h });
}
