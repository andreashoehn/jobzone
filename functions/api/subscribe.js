// Weekly digest subscriptions — €2/month, one summary email per week.
// Storage: KV namespace bound as SUBS (CF dashboard → jobzone → Settings → Functions → KV bindings).
// GET (list) is protected with x-run-key so only the weekly-digest GitHub job can read it.
const H = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
const TTL = 60 * 60 * 24 * 95; // ~95 days: idle subs expire automatically

function json(obj, status) { return new Response(JSON.stringify(obj), { status: status || 200, headers: H }); }

export async function onRequestPost(context) {
  const { request, env } = context;
  const body = await request.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254)
    return json({ ok: false, error: 'invalid_email' }, 400);
  if (!env.SUBS)
    return json({ ok: false, error: 'not_configured' }, 501);

  const k = 'sub:' + email;
  const now = new Date().toISOString();
  const existing = await env.SUBS.get(k);
  if (existing) {
    const s = JSON.parse(existing);
    if (s.status === 'active') return json({ ok: true, status: 'active' });
    if (s.status === 'cancelled') {
      await env.SUBS.put(k, JSON.stringify({ email, status: 'pending', since: now, lastSeen: now }), { expirationTtl: TTL });
      return json({ ok: true, status: 'pending' });
    }
    await env.SUBS.put(k, JSON.stringify(Object.assign({}, s, { lastSeen: now })), { expirationTtl: TTL });
    return json({ ok: true, status: s.status || 'pending' });
  }
  await env.SUBS.put(k, JSON.stringify({ email, status: 'pending', since: now, lastSeen: now }), { expirationTtl: TTL });
  return json({ ok: true, status: 'pending' });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const key = request.headers.get('x-run-key');
  if (!env.RUN_KEY || key !== env.RUN_KEY) return json({ error: 'unauthorized' }, 401);
  if (!env.SUBS) return json({ subscribers: [] });
  const list = await env.SUBS.list({ prefix: 'sub:' });
  const subs = [];
  for (const kk of list.keys) {
    const v = await env.SUBS.get(kk.name);
    if (v) { try { subs.push(JSON.parse(v)); } catch (e) {} }
  }
  return json({ subscribers: subs });
}
