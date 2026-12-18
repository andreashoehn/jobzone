export async function onRequestPost(context) {
  const { request, env } = context;
  const key = request.headers.get('x-run-key');
  if (!env.RUN_KEY || key !== env.RUN_KEY)
    return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: { 'content-type': 'application/json' } });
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
