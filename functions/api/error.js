/**
 * POST /api/error — client-side error beacon sink.
 * Size-capped, shape-validated, never echoes anything back (204 for everything).
 * Entries land in Cloudflare dashboard → Workers → Logs (real-time tail available).
 */
export function onRequestPost({ request }) {
  try {
    const ct = request.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return new Response(null, { status: 204 });
    const body = request.headers.get('content-length');
    if (body && Number(body) > 2000) return new Response(null, { status: 204 });
    return request.text().then(text => {
      if (text.length > 2000) return new Response(null, { status: 204 });
      let d; try { d = JSON.parse(text); } catch { return new Response(null, { status: 204 }); }
      const row = {
        t: new Date().toISOString(),
        m: String(d.m || '').slice(0, 200),
        s: String(d.s || '').slice(0, 120),
        l: Math.min(1e6, Number(d.l) || 0),
        p: String(d.u || '').slice(0, 80),
        ua: String(request.headers.get('user-agent') || '').slice(0, 120),
      };
      if (!row.m) return new Response(null, { status: 204 });
      console.log('JZERR ' + JSON.stringify(row));
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    });
  } catch { return new Response(null, { status: 204 }); }
}
