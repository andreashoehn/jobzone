/**
 * GET /api/status — Operations dashboard for scraper monitoring.
 * Returns last run stats + scrape targets as plain text (no HTML).
 *
 * GUARD — read before touching this file (broke every Pages build once):
 * 1. Pages Functions compile with esbuild. A single syntax error here fails
 *    the WHOLE deployment — commit 46408a1 shipped a python-style ternary
 *    (`x if y ? a : b`) in JS and 7 consecutive commits showed
 *    "No deployment available" until this was fixed.
 * 2. Pages Functions run in workerd: there is NO filesystem access to the
 *    repo. `node:fs` + readFile('data/...') can never work at runtime here.
 *    Both source files are committed to git and therefore deployed as static
 *    assets, so we fetch them from our own origin instead. If either file is
 *    ever gitignored, its section degrades to "unknown" — keep them committed.
 */
export async function onRequestGet({ request }) {
  const base = new URL(request.url).origin;
  const getJSON = async (path) => {
    try {
      const r = await fetch(base + path, { cf: { cacheTtl: 300 } });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  };

  // scraper/sources.json → scrape configuration (meta: generated, target_total, band, ...)
  const state = await getJSON('/scraper/sources.json');
  const meta = (state && state.meta) || {};

  // data/scraped.json → current feed ({ meta: { updated, count, added }, jobs: [ { scrapedAt, ... } ] })
  const data = await getJSON('/data/scraped.json');
  const jobs = data ? (Array.isArray(data.jobs) ? data.jobs : (Array.isArray(data) ? data : [])) : [];
  const totalJobs = jobs.length;
  const c = new Map();
  for (const j of jobs) {
    const k = String(j.scrapedAt || '?').slice(0, 10);
    c.set(k, (c.get(k) || 0) + 1);
  }
  // newest first, last 14 days only
  const dateDist = Object.fromEntries(
    [...c.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14)
  );

  const lines = [
    '=== JOBZONE OPERATIONS DASHBOARD ===',
    '',
    `Sources config generated: ${meta.generated || 'unknown'}`,
    `Target total: ${meta.target_total || 'N/A'} jobs`,
    `Band: ${Array.isArray(meta.band) ? meta.band.join('–') : (meta.band || 'N/A')}`,
    `Population basis: ${meta.population_basis || 'N/A'}`,
    '',
    `Feed updated: ${(data && data.meta && data.meta.updated) || 'unknown'}`,
    `Current jobs in feed: ${totalJobs}${data && data.meta && data.meta.added != null ? ` (+${data.meta.added} new)` : ''}`,
    '',
    'Date distribution (scrapedAt, last 14 days):',
    Object.entries(dateDist).map(([d, n]) => `  ${d}: ${n}`).join('\n') || '  (none)',
    '',
    '=== END DASHBOARD ===',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}
