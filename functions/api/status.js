/**
 * GET /api/status — Operations dashboard for scraper monitoring.
 * Returns last run stats + next targets as plain text (no HTML).
 */
export function onRequestGet({ request }) {
  try {
    // Read state.json for scrape configuration
    const fs = await import('node:fs/promises');
    let meta = { generated: 'unknown' };
    try {
      const state = JSON.parse(await fs.readFile('scraper/sources.json', 'utf8'));
      meta = state.meta || {};
    } catch {}
    
    // Read scraped.json for current job count
    let totalJobs = 0;
    let dateDist = {};
    try {
      const data = JSON.parse(await fs.readFile('data/scraped.json', 'utf8'));
      const jobs = data['jobs'] if (typeof data === 'object') ? data : [];
      totalJobs = jobs.length;
      const c = new Map();
      for(const j of jobs){
        const d = String(j.get('scrapedAt','?')) || '?';
        const k = d.slice(0,10);
        c.set(k, (c.get(k)||0) + 1);
      }
      dateDist = Object.fromEntries(c);
    } catch {}
    
    // Build plain text response
    const lines = [
      '=== JOBZONE OPERATIONS DASHBOARD ===',
      '',
      `Generated: ${meta.generated || 'unknown'}`,
      '',
      `Target total: ${meta.target_total || 'N/A'} jobs`,
      `Band: ${meta.band ? meta.band.join('–') : 'N/A'}`,
      `Population basis: ${meta.population_basis || 'N/A'}`,
      '',
      `Current jobs in feed: ${totalJobs}`,
      '',
      'Date distribution:',
      Object.entries(dateDist).map(([d,n]) => `  ${d}: ${n}`).join('\n'),
      '',
      '=== END DASHBOARD ===',
    ];
    
    return new Response(lines.join('\n'), {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  } catch {
    return new Response('Error reading status files', { status: 500 });
  }
}
