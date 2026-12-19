// Weekly digest subscriptions — €2/month, one summary email per week.
// Storage: KV namespace bound as SUBS (CF dashboard → jobzone → Settings → Functions → KV bindings).
// GET (list) is protected with x-run-key so only the weekly-digest GitHub job can read it.
// C0: constant-time RUN_KEY compare; C3: parse guards + paginated listing + nosniff.
import { constantTimeEqual, NO_SNIFF } from '../_shared/security.js';

const H = { 'content-type': 'application/json', 'access-control-allow-origin': '*', ...NO_SNIFF };
const TTL = 60 * 60 * 24 * 95; // ~95 days: idle subs expire automatically

function json(obj, status) { return new Response(JSON.stringify(obj), { status: status || 200, headers: H }); }

// C3: tolerate corrupt KV payloads instead of throwing (one bad record used to
// 500 the whole subscribe endpoint on POST).
function safeParse(v) { try { const o = JSON.parse(v); return (o && typeof o === 'object') ? o : null; } catch (e) { return null; } }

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
    const s = safeParse(existing);
    if (s === null) {
      // corrupt record → overwrite with a fresh pending entry
      await env.SUBS.put(k, JSON.stringify({ email, status: 'pending', since: now, lastSeen: now }), { expirationTtl: TTL });
      return json({ ok: true, status: 'pending' });
    }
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
  const key = request.headers.get('x-run-key') || '';
  if (!env.RUN_KEY || !(await constantTimeEqual(key, env.RUN_KEY))) return json({ error: 'unauthorized' }, 401);
  if (!env.SUBS) return json({ subscribers: [] });
  // C3: paginate KV listing (list() caps at 1000 keys per call) so the
  // subscriber list stays complete as the list grows past one page.
  const subs = [];
  let cursor;
  do {
    const list = await env.SUBS.list({ prefix: 'sub:', limit: 1000, cursor });
    for (const kk of list.keys) {
      const v = await env.SUBS.get(kk.name);
      if (v) { const s = safeParse(v); if (s) subs.push(s); }
    }
    cursor = list.list_complete ? undefined : list.cursor;
  } while (cursor);
  return json({ subscribers: subs });
}
