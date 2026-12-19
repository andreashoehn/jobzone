#!/usr/bin/env node
/**
 * JobZone static generator — REAL DATA build
 * Reads `data/scraped.json` (written by scraper/agent.py from public job
 * sources: arbeitsagentur.de, jobmensa.de, Adzuna) and emits:
 *   data/jobs.json    - machine-readable catalog (dashboard + AI agents)
 *   job/<slug>.html   - crawlable job detail pages (schema.org JobPosting)
 *   city/<slug>.html  - landing pages for every city with live jobs
 *   c/<slug>.html     - category landing pages
 *   cities.html       - index of cities
 *   sitemap.xml       - all indexable pages
 * Re-run after every scraper pass:  node tools/generate_static.mjs
 *
 * No dummy/seed content. The catalog is whatever the scraper collected.
 * Apply links point at the ORIGINAL listing (real employers, real jobs).
 * Old generated pages (from previous dummy builds) are removed automatically.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://jobzone.pages.dev';
const TODAY = new Date();
const todayISO = TODAY.toISOString().slice(0, 10);

/* ---------- load real scraped catalog ---------- */
const scraped = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'scraped.json'), 'utf8'));
const raw = Array.isArray(scraped.jobs) ? scraped.jobs : [];

/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* B2: only http(s) URLs may reach href attributes — scraped data must not inject javascript: etc. */
const safeUrl = u => /^https?:\/\//i.test(String(u ?? '')) ? String(u) : '';
/* B2: JSON.stringify does not escape "<" — a title containing </script> would break out of the LD+JSON tag */
const ldJson = o => JSON.stringify(o).replace(/</g, '\\u003c');
const slug = s => String(s).toLowerCase()
  .replace(/\u00E4/g, 'ae').replace(/\u00F6/g, 'oe').replace(/\u00FC/g, 'ue').replace(/\u00DF/g, 'ss')
  .normalize('NFD').replace(/[\u0300-\u036F]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/* city normalization: "Charlottenburg, Berlin" / "Berlin, Deutschland" -> Berlin (+ district) */
const KNOWN_CITY = {
  berlin: 'Berlin', hamburg: 'Hamburg', muenchen: 'Munich', koeln: 'Cologne', leipzig: 'Leipzig',
  frankfurt: 'Frankfurt', stuttgart: 'Stuttgart', duesseldorf: 'D\u00fcsseldorf', hannover: 'Hanover',
  london: 'London', paris: 'Paris', amsterdam: 'Amsterdam', brussels: 'Brussels', dublin: 'Dublin',
  madrid: 'Madrid', barcelona: 'Barcelona', lisbon: 'Lisbon', rome: 'Rome', milan: 'Milan',
  vienna: 'Vienna', prague: 'Prague', warsaw: 'Warsaw', copenhagen: 'Copenhagen', stockholm: 'Stockholm',
  oslo: 'Oslo', helsinki: 'Helsinki', athens: 'Athens', zurich: 'Zurich'
};
const CITY_COUNTRY = {
  Berlin: 'Germany', Hamburg: 'Germany', Munich: 'Germany', Cologne: 'Germany', Leipzig: 'Germany',
  Frankfurt: 'Germany', Stuttgart: 'Germany', 'D\u00fcsseldorf': 'Germany', Hanover: 'Germany'
};
function normCity(c) {
  const t = String(c || '').trim();
  const low = t.toLowerCase();
  if (/berlin/.test(low)) return { city: 'Berlin', district: t };
  return { city: t.replace(/,.*/, '').trim(), district: '' };
}
const CAT_NAMES = { other: 'Other' };
const catName = c => CAT_NAMES[c] || c;
const citySlug = c => slug(c);

const jobs = raw.filter(j => j && j.title && j.url).map(j => {
  const { city, district } = normCity(j.city);
  const postedDate = String(j.scrapedAt || '').slice(0, 10) || todayISO;
  const days = Math.max(0, Math.round((Date.now() - new Date(j.scrapedAt || Date.now())) / 86400000));
  return {
    id: j.id, title: String(j.title), company: String(j.company || 'Employer'),
    city, district, country: j.country || CITY_COUNTRY[city] || 'Germany',
    cat: String(j.cat || 'other'), type: String(j.type || 'Full-time'),
    remote: String(j.remote || 'onsite'),
    salMin: (typeof j.salMin === 'number' && j.salMin > 0) ? j.salMin : null,
    salMax: (typeof j.salMax === 'number' && j.salMax > 0) ? j.salMax : null,
    unit: j.unit || null,
    desc: String(j.desc || ''), reqs: Array.isArray(j.reqs) ? j.reqs : [],
    url: String(j.url), source: String(j.source || 'web'),
    scrapedAt: j.scrapedAt || null, postedDate, days
  };
});
console.log(`scraped jobs loaded: ${jobs.length} (of ${raw.length} raw)`);

/* city case-normalization (2026-12-19): merge case variants ("BREMEN"/"Bremen" collided on
   one city slug) and title-case ALL-CAPS names ("SACHSEN" -> "Sachsen", "NORDRHEIN_WESTFALEN"
   -> "Nordrhein-Westfalen") so no source dialect can split or overwrite a city page. */
{
  const variants = new Map();
  for (const j of jobs) {
    const c = String(j.city || '').replace(/_/g, '-').trim();
    const k = c.toLowerCase();
    if (!variants.has(k)) variants.set(k, new Set());
    variants.get(k).add(c);
  }
  const scoreName = s => {
    if (s === s.toUpperCase()) return 0;                       // ALL CAPS
    if (s === s.toLowerCase()) return 1;                       // all lower
    return /^[A-ZÄÖÜ][a-zäöüß]+(?:[- ][A-ZÄÖÜ][a-zäöüß]+)*$/.test(s) ? 3 : 2; // Title Case > mixed
  };
  const titleize = s => s.split(/([- ])/).map(w => /[- ]/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
  const best = new Map();
  for (const [k, set] of variants) {
    let pick = null, pickScore = -1;
    for (const s of set) {
      const sc = scoreName(s);
      if (sc > pickScore || (sc === pickScore && (pick === null || s < pick))) { pick = s; pickScore = sc; }
    }
    best.set(k, pickScore === 0 ? titleize(pick) : pick);
  }
  let changed = 0;
  for (const j of jobs) {
    const c = String(j.city || '').replace(/_/g, '-').trim();
    const b = best.get(c.toLowerCase());
    if (b && b !== j.city) { j.city = b; changed++; }
  }
  if (changed) console.log(`city normalization: ${changed} job(s) remapped`);
}

const slugUsed = new Set();
function uniqueSlug(base) { let s = base, n = 2; while (slugUsed.has(s)) { s = `${base}-${n++}`; } slugUsed.add(s); return s; }
const jobUrl = {};
jobs.forEach(j => { j._slug = uniqueSlug(slug(j.city + ' ' + j.title)); jobUrl[j.id] = `${BASE}/job/${j._slug}`; });
const cities = [...new Set(jobs.map(j => j.city))].sort();
const cats = [...new Set(jobs.map(j => j.cat))].sort();
const cityUrl = {}, catUrl = {};
cities.forEach(c => cityUrl[c] = `${BASE}/city/${citySlug(c)}`);
cats.forEach(c => catUrl[c] = `${BASE}/c/${slug(catName(c))}`);

const jobsIn = (city, cat) => jobs.filter(j => (!city || j.city === city) && (!cat || j.cat === cat));
const salText = j => j.salMin ? (j.salMin === j.salMax ? `${j.salMin} ${j.unit}` : `${j.salMin}\u2013${j.salMax} ${j.unit}`) : 'Negotiable';
const remoteText = j => ({ onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote', mobile: 'Mobile / field' })[j.remote] || 'On-site';
const employmentType = j => ({ 'Full-time': 'FULL_TIME', 'Part-time': 'PART_TIME', 'Freelance': 'CONTRACTOR', 'Agency': 'OTHER' }[j.type] || 'OTHER');
const unitCode = j => (j.unit === '\u20AC/h') ? 'HOUR' : 'MONTH';
const postedAgo = j => j.days === 0 ? 'today' : j.days === 1 ? '1 day ago' : `${j.days} days ago`;
const sourceLabel = j => ({ 'arbeitsagentur.de': 'Arbeitsagentur', 'jobmensa.de': 'jobmensa', 'adzuna': 'Adzuna' }[j.source] || j.source);

/* ---------- shared chrome (current palette: deep teal / cream) ---------- */
const CSS = `
:root{--bg:#fbf7ef;--ink:#17303d;--teal:#17546f;--accent:#d8a94f;--line:#e6ddcc;--mut:#5c6b73}
*{box-sizing:border-box;margin:0}body{background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
a{color:var(--teal);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:900px;margin:0 auto;padding:0 16px 60px}
.top{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line);background:var(--bg);position:sticky;top:0;z-index:5;max-width:900px;margin:0 auto}
.brand{font-weight:800;font-size:18px;white-space:nowrap;color:var(--ink)}
.top nav{margin-left:auto;display:flex;gap:12px;font-size:13.5px;flex-wrap:wrap}
.crumb{font-size:12.5px;color:var(--mut);margin:14px 0 6px}.crumb a{color:var(--mut)}
h1{font-size:30px;line-height:1.15;margin:6px 0 10px;font-weight:800}
.badges{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.badge{font-size:12px;font-weight:700;border-radius:99px;padding:4px 10px;background:#efe7d6;color:var(--teal)}
.meta{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;margin:14px 0}
.meta div{background:#fff;border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:13.5px}
.meta b{display:block;font-size:11.5px;color:var(--mut);font-weight:600;text-transform:uppercase;letter-spacing:.4px}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:14px}
.cta{display:inline-block;background:var(--teal);color:#fff;font-weight:700;border-radius:10px;padding:12px 22px;margin:6px 6px 0 0}
.cta.ghost{background:#fff;color:var(--teal);border:1px solid var(--line)}
h2{font-size:21px;margin:26px 0 10px}.mut{color:var(--mut)}
ul{padding-left:20px}li{margin:4px 0}
.jobrow{display:block;background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:8px}
.jobrow:hover{border-color:var(--teal);text-decoration:none}
.jobrow b{font-size:15.5px}.jobrow .sub{display:block;font-size:13px;color:var(--mut);margin-top:2px}
.pills{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.pill{display:inline-block;font-size:13px;border:1px solid var(--line);border-radius:99px;padding:5px 11px;background:#fff}
.pill b{color:var(--ink)}
.foot{color:var(--mut);font-size:12.5px;text-align:center;margin-top:30px;border-top:1px solid var(--line);padding-top:14px}
@media (max-width:560px){.top nav{font-size:12px;gap:8px}h1{font-size:24px}.meta{grid-template-columns:1fr 1fr}}
`;

/* B1: CSP style-src 'self' blocks inline <style> — emit external stylesheet instead */
fs.mkdirSync(path.join(ROOT, 'css'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'css', 'seo.css'), CSS.trim() + '\n');

function chrome(title, desc, body, canonical, jsonldList, ogtype = 'website') {
  const jsonldTags = (jsonldList || []).map(o => `<script type="application/ld+json">${ldJson(o)}</script>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="${ogtype}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:site_name" content="JobZone">
<meta property="og:image" content="${BASE}/android-chrome-512x512.png">
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="#fbf7ef">
<link rel="icon" type="image/svg+xml" href="${BASE}/favicon.svg">
<link rel="apple-touch-icon" href="${BASE}/apple-touch-icon.png">
${jsonldTags}
<link rel="stylesheet" href="/css/seo.css">
<link rel="alternate" type="application/rss+xml" title="JobZone jobs (RSS)" href="/feed.xml">
<script src="/vendor/share.js" defer></script>
</head>
<body>
<div class="top"><a class="brand" href="${BASE}/">\ud83d\udcbc <b>JobZone</b></a><nav><a href="${BASE}/#jobs">Jobs</a><a href="${BASE}/cities">Cities</a><a href="${BASE}/digest">Digest</a><a href="${BASE}/for-employers">For employers</a></nav></div>
<div class="wrap">
${body}
<footer class="foot">JobZone \u00b7 free job board \u00b7 <a href="${BASE}/">app</a> \u00b7 <a href="${BASE}/sitemap.xml">sitemap</a><br>Listings are aggregated from public job sources \u2014 applications go to the original employer or platform. Updated daily.</footer>
</div>
</body>
</html>\n`;
}

const crumb = items => `<nav class="crumb" aria-label="Breadcrumb">${items.map((it, n) => n < items.length - 1 ? `<a href="${it[1]}">${esc(it[0])}</a> &rsaquo; ` : esc(it[0])).join('')}</nav>`;

/* ---------- wipe previously generated pages (removes old dummy builds) ---------- */
for (const dir of ['job', 'city', 'c']) {
  const d = path.join(ROOT, dir);
  if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) if (f.endsWith('.html')) fs.unlinkSync(path.join(d, f));
}

/* ---------- job pages ---------- */
for (const j of jobs) {
  const url = jobUrl[j.id];
  const ld = {
    '@context': 'https://schema.org', '@type': 'JobPosting',
    title: j.title,
    description: j.desc + (j.reqs && j.reqs.length ? '\n\nRequirements: ' + j.reqs.join('; ') : ''),
    identifier: { '@value': j.id, '@propertyID': 'jobzone' },
    datePosted: j.postedDate,
    employmentType: employmentType(j),
    hiringOrganization: { '@type': 'Organization', name: j.company },
    url
  };
  if (j.salMin) ld.baseSalary = { '@type': 'MonetaryAmount', currency: 'EUR', value: { '@type': 'QuantitativeValue', minValue: j.salMin, maxValue: j.salMax || j.salMin, unitText: unitCode(j) } };
  if (j.remote === 'remote') {
    ld.jobLocationType = 'TELECOMMUTE';
  } else {
    ld.jobLocation = { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: j.district ? `${j.district}, ${j.city}` : j.city, addressCountry: j.country === 'Germany' ? 'DE' : j.country } };
  }
  const bc = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: BASE + '/' },
    { '@type': 'ListItem', position: 2, name: `Jobs in ${j.city}`, item: cityUrl[j.city] },
    { '@type': 'ListItem', position: 3, name: j.title, item: url }
  ] };
  const moreCity = jobs.filter(x => x.city === j.city && x.id !== j.id).slice(0, 8);
  const moreCat = jobs.filter(x => x.cat === j.cat && x.id !== j.id).slice(0, 8);
  const row = x => `<a class="jobrow" href="${jobUrl[x.id]}"><b>${esc(x.title)}</b><span class="sub">${esc(x.company)} \u00b7 ${esc(x.type)} \u00b7 ${esc(salText(x))} \u00b7 ${esc(remoteText(x))}</span></a>`;
  const meta = `
<div class="meta">
<div><b>Salary</b>${esc(salText(j))}</div>
<div><b>Type</b>${esc(j.type)}</div>
<div><b>Work mode</b>${esc(remoteText(j))}</div>
<div><b>Posted</b>${esc(postedAgo(j))}</div>
<div><b>Location</b>${esc(j.district ? `${j.district}, ${j.city}` : j.city)}</div>
<div><b>Source</b>${esc(sourceLabel(j))}</div>
</div>`;
  const body = `
${crumb([['Home', BASE + '/'], [`Jobs in ${j.city}`, cityUrl[j.city]], [j.title, url]])}
<h1>${esc(j.title)}</h1>
<div class="badges"><span class="badge">${esc(catName(j.cat))}</span><span class="badge">${esc(j.type)}</span>${j.remote === 'remote' ? '<span class="badge">Remote</span>' : ''}</div>
<p class="mut">by <b>${esc(j.company)}</b> \u00b7 ${esc(j.district ? `${j.district}, ` : '')}${esc(j.city)}, ${esc(j.country)}</p>
${meta}
<div class="card"><h2 class="mt-0">About this job</h2><p>${esc(j.desc)}</p></div>
${j.reqs && j.reqs.length ? `<div class="card"><h2 class="mt-0">Requirements</h2><ul>${j.reqs.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
<p>${safeUrl(j.url) ? `<a class="cta" href="${esc(safeUrl(j.url))}" rel="noopener nofollow" target="_blank">\u2197 Apply on ${esc(sourceLabel(j))} (original listing)</a>` : ''}<a class="cta ghost" href="${BASE}/">\ud83d\uddfa See all jobs on the map</a> <button class="cta ghost" data-share data-title="${esc(j.title)} \u2014 ${esc(j.company)} (${esc(j.city)})" data-text="${esc(salText(j) + ' \u00b7 ' + j.type + ' \u00b7 ' + remoteText(j))}" data-url="${esc(url)}">\u2934 Share this job</button></p>
${moreCity.length ? `<h2>More jobs in ${esc(j.city)}</h2>${moreCity.map(row).join('')}` : ''}
${moreCat.length ? `<h2>More ${esc(catName(j.cat))} jobs</h2>${moreCat.map(row).join('')}
<p><a href="${catUrl[j.cat]}">All ${esc(catName(j.cat))} jobs \u2192</a></p>` : ''}
`;
  fs.writeFileSync(path.join(ROOT, 'job', j._slug + '.html'), chrome(`${j.title} \u2014 ${j.company} in ${j.city} | JobZone`, `${j.title} at ${j.company} in ${j.city}: ${salText(j)}, ${j.type}, ${remoteText(j)}. See the original listing and apply free.`, body, url, [ld, bc], 'JobPosting'));
}
console.log(`job pages: ${jobs.length}`);

/* ---------- city pages ---------- */
for (const c of cities) {
  const js = jobsIn(c, null);
  const url = cityUrl[c];
  const others = cities.filter(x => x !== c).slice(0, 8);
  const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: `Jobs in ${c}`, url, isPartOf: { '@type': 'WebSite', name: 'JobZone', url: BASE + '/' }, mainEntity: { '@type': 'ItemList', itemListElement: js.slice(0, 20).map((j, n) => ({ '@type': 'ListItem', position: n + 1, url: jobUrl[j.id], name: j.title })) } };
  const body = `
${crumb([['Home', BASE + '/'], [`Jobs in ${c}`, url]])}
<h1>Jobs in ${esc(c)}</h1>
<p class="mut">${js.length} open positions in ${esc(c)}${CITY_COUNTRY[c] ? ', ' + esc(CITY_COUNTRY[c]) : ''} \u00b7 aggregated from public job boards \u00b7 updated daily</p>
<h2>All ${esc(c)} jobs</h2>
${js.map(j => `<a class="jobrow" href="${jobUrl[j.id]}"><b>${esc(j.title)}</b><span class="sub">${esc(j.company)} \u00b7 ${esc(catName(j.cat))} \u00b7 ${esc(j.type)} \u00b7 ${esc(salText(j))} \u00b7 ${esc(remoteText(j))} \u00b7 ${esc(postedAgo(j))}</span></a>`).join('')}
${others.length ? `<h2>Other cities</h2>
<div class="pills">${others.map(o => `<a class="pill" href="${cityUrl[o]}"><b>${esc(o)}</b> \u00b7 ${jobsIn(o, null).length}</a>`).join('')}<a class="pill" href="${BASE}/cities">All cities \u2192</a></div>` : ''}
`;
  fs.writeFileSync(path.join(ROOT, 'city', citySlug(c) + '.html'), chrome(`Jobs in ${c} \u2014 ${js.length} open positions | JobZone`, `${js.length} live jobs in ${c}: trades, care, retail, tech and more. Updated daily, free to browse.`, body, url, [ld]));
}
console.log(`city pages: ${cities.length}`);

/* ---------- category pages ---------- */
for (const cat of cats) {
  const js = jobsIn(null, cat);
  const url = catUrl[cat];
  const cityCount = new Map(); js.forEach(j => cityCount.set(j.city, (cityCount.get(j.city) || 0) + 1));
  const others = cats.filter(x => x !== cat).slice(0, 11);
  const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: `${catName(cat)} jobs`, url, isPartOf: { '@type': 'WebSite', name: 'JobZone', url: BASE + '/' }, mainEntity: { '@type': 'ItemList', itemListElement: js.slice(0, 20).map((j, n) => ({ '@type': 'ListItem', position: n + 1, url: jobUrl[j.id], name: j.title })) } };
  const body = `
${crumb([['Home', BASE + '/'], [`${catName(cat)} jobs`, url]])}
<h1>${esc(catName(cat))} jobs</h1>
<p class="mut">${js.length} open ${esc(catName(cat)).toLowerCase()} positions \u00b7 updated daily \u00b7 free to browse</p>
${cityCount.size > 1 ? `<h2>Where</h2>
<div class="pills">${[...cityCount].sort((a, b) => b[1] - a[1]).map(([c, n]) => `<a class="pill" href="${cityUrl[c]}"><b>${esc(c)}</b> \u00b7 ${n}</a>`).join('')}</div>` : ''}
<h2>All ${esc(catName(cat))} jobs</h2>
${js.map(j => `<a class="jobrow" href="${jobUrl[j.id]}"><b>${esc(j.title)}</b><span class="sub">${esc(j.company)} \u00b7 ${esc(j.city)} \u00b7 ${esc(j.type)} \u00b7 ${esc(salText(j))} \u00b7 ${esc(remoteText(j))} \u00b7 ${esc(postedAgo(j))}</span></a>`).join('')}
<h2>Other categories</h2>
<div class="pills">${others.map(o => `<a class="pill" href="${catUrl[o]}"><b>${esc(catName(o))}</b> \u00b7 ${jobsIn(null, o).length}</a>`).join('')}</div>
`;
  fs.writeFileSync(path.join(ROOT, 'c', slug(catName(cat)) + '.html'), chrome(`${catName(cat)} jobs \u2014 ${js.length} open positions | JobZone`, `${js.length} live ${catName(cat).toLowerCase()} jobs: updated daily, free to browse, apply on the original listing.`, body, url, [ld]));
}
console.log(`category pages: ${cats.length}`);

/* ---------- cities index ---------- */
{
  const url = `${BASE}/cities`;
  const body = `
${crumb([['Home', BASE + '/'], ['All cities', url]])}
<h1>Jobs by city</h1>
<p class="mut">${jobs.length} live positions \u00b7 updated daily from public job boards</p>
<div class="pills">${cities.map(c => `<a class="pill" href="${cityUrl[c]}"><b>${esc(c)}</b> \u00b7 ${jobsIn(c, null).length}</a>`).join('')}</div>
`;
  fs.writeFileSync(path.join(ROOT, 'cities.html'), chrome('Jobs by city \u2014 all locations | JobZone', 'Browse JobZone jobs by city. Live listings, updated daily.', body, url, null));
}

/* ---------- data/jobs.json (dashboard + AI agents read this) ---------- */
fs.writeFileSync(path.join(ROOT, 'data', 'jobs.json'), JSON.stringify({ generated: todayISO, base: BASE, source: 'scraped.json', count: jobs.length, jobs: jobs.map(j => ({ ...j, url: jobUrl[j.id], externalUrl: j.url, datePosted: j.postedDate })) }, null, 1));

/* ---------- sitemap.xml ---------- */
{
  const urls = ['/', '/for-employers', '/cities', ...jobs.map(j => `/job/${j._slug}`), ...cities.map(c => `/city/${citySlug(c)}`), ...cats.map(c => `/c/${slug(catName(c))}`), '/digest']
    .map(u => `  <url>\n    <loc>${BASE}${u === '/' ? '/' : u}</loc>\n    <lastmod>${todayISO}</lastmod>\n    <changefreq>${u === '/' ? 'daily' : 'weekly'}</changefreq>\n  </url>`).join('\n');
  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
}

/* ---------- inject live SEO pills into hand-written index.html ---------- */
{
  const idxPath = path.join(ROOT, 'index.html');
  if (fs.existsSync(idxPath)) {
    let idx = fs.readFileSync(idxPath, 'utf8');
    const inject = (text, marker, inner) => {
      const re = new RegExp(`(<!--GEN:${marker}-->)[\\s\\S]*?(<!--GEN:${marker}-->)`);
      return re.test(idx) ? idx.replace(re, `$1${inner}$2`) : idx;
    };
    const byCity = new Map();
    jobs.forEach(j => byCity.set(j.city, (byCity.get(j.city) || 0) + 1));
    const cityPills = [...byCity.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
      .map(([c, n]) => `<a class="seopill" href="/city/${citySlug(c)}">${esc(c)} <b>${n}</b></a>`).join('\n    ')
      + `\n    <a class="seopill" href="/cities">All cities \u2192</a>`;
    const byCat = new Map();
    jobs.forEach(j => { const k = catName(j.cat); byCat.set(k, (byCat.get(k) || 0) + 1); });
    const catPills = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
      .map(([k, n]) => `<a class="seopill" href="/c/${slug(k)}">${esc(k)} <b>${n}</b></a>`).join('\n    ');
    idx = inject(idx, 'CITYPILLS', cityPills);
    idx = inject(idx, 'CATPILLS', catPills);
    fs.writeFileSync(idxPath, idx);
    console.log('index.html: SEO pills injected (cities: ' + byCity.size + ', cats: ' + byCat.size + ')');
  }
}

/* ---------- feeds: RSS 2.0 + ICS (global + per city) ---------- */
const FEED_CAP_XML = 100, FEED_CAP_ICS = 500, FEED_CAP_CITY = 300;
const dateKey = j => String(j.postedDate || j.scrapedAt || '').slice(0, 10);
const byDateDesc = (a, b) => dateKey(b).localeCompare(dateKey(a));
const rfc822 = d => { const t = new Date(d); return isNaN(t) ? TODAY.toUTCString() : t.toUTCString(); };

function rssFeed(list, title, link, desc) {
  const items = list.map(j => `    <item>
      <title>${esc(j.title + ' \u2014 ' + j.company + ' (' + j.city + ')')}</title>
      <link>${esc(jobUrl[j.id])}</link>
      <guid isPermaLink="false">${esc(j.id)}</guid>
      <pubDate>${rfc822(j.postedDate || j.scrapedAt || TODAY)}</pubDate>
      <description>${esc(`${salText(j)} \u00b7 ${j.type} \u00b7 ${remoteText(j)} \u00b7 ${j.city}${j.district ? ', ' + j.district : ''} \u2014 via ${sourceLabel(j)}. Original: ${j.url}`)}</description>
    </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${esc(title)}</title>
  <link>${esc(link)}</link>
  <description>${esc(desc)}</description>
  <language>en</language>
  <ttl>60</ttl>
  <lastBuildDate>${TODAY.toUTCString()}</lastBuildDate>
  <atom:link href="${esc(link)}" rel="self" type="application/rss+xml"/>
${items}
</channel>
</rss>
`;
}

const icsEsc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function icsFold(line) {
  const out = []; let cur = '', bytes = 0, first = true;
  for (const ch of line) {
    const b = Buffer.byteLength(ch, 'utf8');
    if (bytes + b > (first ? 75 : 74)) { out.push(first ? cur : ' ' + cur); first = false; cur = ch; bytes = b; }
    else { cur += ch; bytes += b; }
  }
  if (cur) out.push(first ? cur : ' ' + cur);
  return out.join('\r\n');
}
const icsDate = j => { const d = dateKey(j); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.replace(/-/g, '') : todayISO.replace(/-/g, ''); };
const icsNextDay = ymd => { const d = new Date(ymd.slice(0, 4) + '-' + ymd.slice(4, 6) + '-' + ymd.slice(6, 8) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10).replace(/-/g, ''); };
const icsStamp = j => { const d = new Date(j.scrapedAt || TODAY); return (isNaN(d) ? TODAY : d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };

function icsFeed(list, calName) {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//JobZone//Job Feed 1.0//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + icsEsc(calName), 'X-WR-TIMEZONE:UTC'
  ];
  for (const j of list) {
    const dt = icsDate(j), url = jobUrl[j.id];
    lines.push('BEGIN:VEVENT',
      'UID:' + String(j.id).replace(/[^a-zA-Z0-9_-]/g, '') + '@jobzone.pages.dev',
      'DTSTAMP:' + icsStamp(j),
      'DTSTART;VALUE=DATE:' + dt,
      'DTEND;VALUE=DATE:' + icsNextDay(dt),
      'SUMMARY:' + icsEsc(j.title + ' \u2014 ' + j.company),
      'DESCRIPTION:' + icsEsc(`${salText(j)} \u00b7 ${j.type} \u00b7 ${remoteText(j)} \u00b7 ${j.city}. Open: ${url}`),
      'URL:' + url,
      'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

fs.mkdirSync(path.join(ROOT, 'feeds'), { recursive: true });
const sorted = [...jobs].sort(byDateDesc);
fs.writeFileSync(path.join(ROOT, 'feed.xml'), rssFeed(sorted.slice(0, FEED_CAP_XML), 'JobZone \u2014 new jobs (EU)', BASE + '/feed.xml', 'Latest job listings across JobZone: trades, care, retail, tech and more. Updated daily.'));
fs.writeFileSync(path.join(ROOT, 'feed.ics'), icsFeed(sorted.slice(0, FEED_CAP_ICS), 'JobZone \u2014 all jobs'));
for (const c of cities) {
  const cl = jobsIn(c).sort(byDateDesc);
  fs.writeFileSync(path.join(ROOT, 'feeds', citySlug(c) + '.xml'), rssFeed(cl.slice(0, FEED_CAP_CITY), `JobZone \u2014 jobs in ${c}`, cityUrl[c], `Live job listings in ${c}. Updated daily.`));
  fs.writeFileSync(path.join(ROOT, 'feeds', citySlug(c) + '.ics'), icsFeed(cl.slice(0, FEED_CAP_CITY), `JobZone \u2014 ${c} jobs`));
}
console.log('feeds: feed.xml, feed.ics, feeds/' + cities.length + ' cities x2');

/* ---------- weekly digest (/digest): shareable, print-friendly, last 7 days ---------- */
const weekJobs = jobs.filter(j => typeof j.days === 'number' && j.days >= 0 && j.days <= 7).sort((a, b) => a.days - b.days);
const wCities = new Set(weekJobs.map(j => j.city)).size;
const fmtD = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const weekLabel = `${fmtD(new Date(Date.now() - 7 * 86400000))} \u2013 ${fmtD(new Date())}`;
const digestUrl = BASE + '/digest';
const dRows = weekJobs.slice(0, 80).map(j => `<a class="jobrow" href="${jobUrl[j.id]}"><b>${esc(j.title)}</b><span class="sub">${esc(j.company)} \u00b7 ${esc(j.city)} \u00b7 ${esc(j.type)} \u00b7 ${esc(salText(j))} \u00b7 ${esc(remoteText(j))} \u00b7 ${esc(postedAgo(j))}</span></a>`).join('');
const digestBody = `<h1>\ud83d\udcbc New jobs this week</h1>
<p class="mut">${weekLabel} \u00b7 <b>${weekJobs.length}</b> new jobs \u00b7 <b>${wCities}</b> cities \u00b7 updated daily \u00b7 free</p>
<p><a class="cta ghost" href="${BASE}/feed.xml">RSS feed</a> <a class="cta ghost" href="${BASE}/feed.ics">Calendar (ICS)</a> <a class="cta ghost" href="${BASE}/">Live map</a></p>
<p><button class="cta" data-share data-title="JobZone \u2014 ${weekJobs.length} new jobs this week" data-text="New jobs ${weekLabel}: ${weekJobs.length} openings across ${wCities} EU cities. Free weekly digest." data-url="${digestUrl}">\u2934 Share this digest</button></p>
${dRows || `<p class="mut">No new jobs in the last 7 days \u2014 browse the <a href="${BASE}/">live map</a> or check back soon.</p>`}
${weekJobs.length > 80 ? `<p><a class="cta ghost" href="${BASE}/">All ${weekJobs.length} jobs on the map \u2192</a></p>` : ''}
<h2>Never miss a week</h2>
<p class="mut">Add the <a href="${BASE}/feed.xml">RSS feed</a> or the <a href="${BASE}/feed.ics">calendar feed</a> \u2014 new jobs arrive automatically. Paid subscribers also get instant push notifications.</p>`;
fs.writeFileSync(path.join(ROOT, 'digest.html'), chrome(`JobZone weekly digest \u2014 ${weekJobs.length} new jobs (${weekLabel}) | JobZone`, `${weekJobs.length} new jobs across ${wCities} EU cities this week. Free, shareable, updated daily.`, digestBody, digestUrl, null));
console.log('digest: digest.html (' + weekJobs.length + ' jobs, last 7 days)');
console.log('done: data/jobs.json, job/, city/, c/, cities.html, sitemap.xml, feeds, digest.html');
