// C2: onRequest (not just Post) so non-POST methods get a clean 405 JSON
// instead of falling through to the SPA HTML with a 200.
// C0: constant-time RUN_KEY compare via shared helper.
import { constantTimeEqual, NO_SNIFF } from '../_shared/security.js';

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'POST')
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405, headers: { 'content-type': 'application/json', ...NO_SNIFF } });
  const key = request.headers.get('x-run-key') || '';
  if (!env.RUN_KEY || !(await constantTimeEqual(key, env.RUN_KEY)))
    return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: { 'content-type': 'application/json', ...NO_SNIFF } });
  if (!env.GH_TOKEN)
    return new Response(JSON.stringify({ error: 'gh_token_missing' }), { status: 500, headers: { 'content-type': 'application/json', ...NO_SNIFF } });
  const body = await request.json().catch(() => ({}));
  const smoke = body.smoke !== false;
  const r = await fetch('https://api.github.com/repos/andreashoehn/jobzone/actions/workflows/scrape-test.yml/dispatches', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + env.GH_TOKEN, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'jobzone-pages' },
    body: JSON.stringify({ ref: 'main', inputs: { smoke: String(smoke) } })
  });
  if (r.status !== 204) return new Response(JSON.stringify({ error: 'github ' + r.status }), { status: 502, headers: { 'content-type': 'application/json' } });
  return new Response(JSON.stringify({ ok: true, smoke }), { headers: { 'content-type': 'application/json' } });
}
