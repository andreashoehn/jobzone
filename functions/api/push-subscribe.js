/* POST {action:"subscribe"|"unsubscribe", subscription, city?} -> KV SUBS, key push:sub:<sha256(endpoint)> */
const H = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');
export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { return json({ ok: false, error: 'bad json' }, 400); }
  const sub = b.subscription;
  if (!sub || !sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return json({ ok: false, error: 'bad subscription' }, 400);
  const key = 'push:sub:' + await hex(sub.endpoint);
  if (b.action === 'unsubscribe') { await env.SUBS.delete(key); return json({ ok: true, removed: true }); }
  await env.SUBS.put(key, JSON.stringify({ subscription: sub, city: b.city || '', ts: Date.now() }));
  return json({ ok: true, subscribed: true });
}
export async function onRequestGet() { return json({ ok: true, hint: 'POST {action, subscription, city?}' }, 405); }
