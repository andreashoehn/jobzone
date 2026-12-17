#!/usr/bin/env node
/**
 * JobZone static generator
 * Reads `seedJobs` from index.html (single source of truth) and emits:
 *   data/jobs.json          - machine-readable job catalog (agents + dashboard)
 *   job/<slug>.html         - 60 crawlable job detail pages (schema.org JobPosting)
 *   city/<slug>.html        - 28 city landing pages
 *   c/<slug>.html           - 10 category landing pages
 *   cities.html             - index of all cities
 *   sitemap.xml             - all indexable pages
 *   llms-full.txt           - full markdown catalog for AI agents
 * Re-run after editing the seed jobs:  node tools/generate_static.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://jobzone.pages.dev';
const TODAY = new Date();
const todayISO = TODAY.toISOString().slice(0, 10);

/* ---------- extract seedJobs from index.html ---------- */
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const marker = 'const seedJobs';
const i = html.indexOf(marker);
if (i < 0) throw new Error('seedJobs not found in index.html');
const start = html.indexOf('[', i);
let depth = 0, end = start;
for (let j = start; j < html.length; j++) {
  const c = html[j];
  if (c === '[') depth++;
  else if (c === ']') { depth--; if (depth === 0) { end = j + 1; break; } }
}
const jobs = eval(html.slice(start, end));
console.log(`seedJobs parsed: ${jobs.length} jobs`);

/* ---------- helpers ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = s => String(s).toLowerCase()
  .replace(/\u00E4/g, 'ae').replace(/\u00F6/g, 'oe').replace(/\u00FC/g, 'ue').replace(/\u00DF/g, 'ss')
  .normalize('NFD').replace(/[\u0300-\u036F]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const LANG_NAMES = { en:'English', es:'Spanish', de:'German', tr:'Turkish', pl:'Polish', uk:'Ukrainian', bg:'Bulgarian', ar:'Arabic', ru:'Russian', sr:'Serbian', it:'Italian', fr:'French', ro:'Romanian', nl:'Dutch', ca:'Catalan', pt:'Portuguese', cs:'Czech', da:'Danish', sv:'Swedish', fi:'Finnish', el:'Greek' };
const langName = c => LANG_NAMES[c] || c.toUpperCase();

const COUNTRIES = {
  Berlin:'Germany', Hamburg:'Germany', Munich:'Germany', Cologne:'Germany', Leipzig:'Germany',
  Frankfurt:'Germany', Stuttgart:'Germany', 'Düsseldorf':'Germany', Hanover:'Germany',
  London:'United Kingdom', Paris:'France', Amsterdam:'Netherlands', Brussels:'Belgium', Dublin:'Ireland',
  Madrid:'Spain', Barcelona:'Spain', Lisbon:'Portugal', Rome:'Italy', Milan:'Italy',
  Vienna:'Austria', Prague:'Czechia', Warsaw:'Poland', Copenhagen:'Denmark', Stockholm:'Sweden',
  Oslo:'Norway', Helsinki:'Finland', Athens:'Greece', Zurich:'Switzerland'
};
const citySlug = c => slug(c);


// unique slugs
const slugUsed = new Set();
function uniqueSlug(base) { let s = base, n = 2; while (slugUsed.has(s)) { s = `${base}-${n++}`; } slugUsed.add(s); return s; }
const jobUrl = {}, cityUrl = {}, catUrl = {};
jobs.forEach(j => { j._slug = uniqueSlug(slug(j.city + ' ' + j.title)); jobUrl[j.id] = `${BASE}/job/${j._slug}.html`; });
const cities = [...new Set(jobs.map(j => j.city))];
const cats = [...new Set(jobs.map(j => j.cat))];
cities.forEach(c => cityUrl[c] = `${BASE}/city/${citySlug(c)}.html`);
cats.forEach(c => catUrl[c] = `${BASE}/c/${slug(c)}.html`);

const byId = Object.fromEntries(jobs.map(j => [j.id, j]));
const jobsIn = (city, cat) => jobs.filter(j => (!city || j.city === city) && (!cat || j.cat === cat));
const datePosted = j => { const d = new Date(TODAY); d.setDate(d.getDate() - (j.posted || 0)); return d.toISOString().slice(0, 10); };
const validThrough = j => { const d = new Date(TODAY); d.setDate(d.getDate() + 45); return d.toISOString().slice(0, 10); };
const salText = j => j.salMin === j.salMax ? `${j.salMin} ${j.unit}` : `${j.salMin}\u2013${j.salMax} ${j.unit}`;
const remoteText = j => ({ onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote', mobile: 'Mobile / field' })[j.remote || 'onsite'] || 'On-site';
const relText = { FULL_TIME:'Full-time', PART_TIME:'Part-time', CONTRACTOR:'Freelance', OTHER:'Agency' };
const employmentType = j => ({ 'Full-time':'FULL_TIME', 'Part-time':'PART_TIME', 'Freelance':'CONTRACTOR', 'Agency':'OTHER' }[j.type] || 'OTHER');
const unitCode = j => j.unit === '\u20AC/h' ? 'HOUR' : 'MONTH';
const postedAgo = j => j.posted === 0 ? 'today' : j.posted === 1 ? '1 day ago' : `${j.posted} days ago`;

/* ---------- shared chrome ---------- */
const CSS = `
:root{--bg:#f7f8fa;--card:#fff;--line:#dfe3e8;--txt:#1c2028;--mut:#6b7280;--acc:#e0356e;--acc2:#f0762a;--ok:#0d9e6e}
*{box-sizing:border-box;margin:0}body{background:var(--bg);color:var(--txt);font:16px/1.55 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
a{color:var(--acc);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:900px;margin:0 auto;padding:0 16px 60px}
.top{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(255,255,255,.94);position:sticky;top:0;z-index:5;max-width:900px;margin:0 auto}
.brand{font-weight:800;font-size:18px;white-space:nowrap}.brand b{background:linear-gradient(90deg,var(--acc),var(--acc2));-webkit-background-clip:text;background-clip:text;color:transparent}
.top nav{margin-left:auto;display:flex;gap:12px;font-size:13.5px;flex-wrap:wrap}
.crumb{font-size:12.5px;color:var(--mut);margin:14px 0 6px}.crumb a{color:var(--mut)}
h1{font-size:30px;line-height:1.15;margin:6px 0 10px;font-weight:800}
.badges{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.badge{font-size:12px;font-weight:700;border-radius:99px;padding:4px 10px}
.b-verified{background:rgba(13,158,110,.12);color:var(--ok)}.b-featured{background:linear-gradient(90deg,var(--acc),var(--acc2));color:#fff}.b-reloc{background:rgba(240,118,42,.12);color:var(--acc2)}
.meta{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;margin:14px 0}
.meta div{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:13.5px}
.meta b{display:block;font-size:11.5px;color:var(--mut);font-weight:600;text-transform:uppercase;letter-spacing:.4px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:14px;box-shadow:0 1px 3px rgba(16,24,40,.06)}
.cta{display:inline-block;background:linear-gradient(90deg,var(--acc),var(--acc2));color:#fff;font-weight:700;border-radius:10px;padding:12px 22px;margin:6px 6px 0 0}
.cta.ghost{background:#fff;color:var(--txt);border:1px solid var(--line)}
h2{font-size:21px;margin:26px 0 10px}.mut{color:var(--mut)}
ul{padding-left:20px}li{margin:4px 0}
.jobrow{display:block;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:8px}
.jobrow:hover{border-color:var(--acc);text-decoration:none}
.jobrow b{font-size:15.5px}.jobrow .sub{display:block;font-size:13px;color:var(--mut);margin-top:2px}
.pills{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.pill{display:inline-block;font-size:13px;border:1px solid var(--line);border-radius:99px;padding:5px 11px;background:var(--card)}
.pill b{color:var(--txt)}
.foot{color:var(--mut);font-size:12.5px;text-align:center;margin-top:30px;border-top:1px solid var(--line);padding-top:14px}
@media (max-width:560px){.top nav{font-size:12px;gap:8px}h1{font-size:24px}.meta{grid-template-columns:1fr 1fr}}
`;

function chrome(title, desc, body, canonical, jsonldList, ogtype = 'website') {
  const jsonldTags = (jsonldList || []).map(o => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join('\n');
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
<meta name="theme-color" content="#f7f8fa">
<link rel="icon" type="image/svg+xml" href="${BASE}/favicon.svg">
<link rel="apple-touch-icon" href="${BASE}/apple-touch-icon.png">
${jsonldTags}
<style>${CSS}</style>
</head>
<body>
<div class="top"><a class="brand" href="${BASE}/">\ud83d\udcbc <b>JobZone</b></a><nav><a href="${BASE}/#jobs">Jobs</a><a href="${BASE}/cities.html">Cities</a><a href="${BASE}/for-employers.html">For employers</a><a href="${BASE}/llms.txt">For agents</a></nav></div>
<div class="wrap">
${body}
<footer class="foot">JobZone \u00b7 free job board \u00b7 <a href="${BASE}/">app</a> \u00b7 <a href="${BASE}/sitemap.xml">sitemap</a> \u00b7 <a href="${BASE}/llms.txt">llms.txt</a><br>Sandbox build: listings are synthetic seed data; applications stay in your browser.</footer>
</div>
</body>
</html>\n`;
}

const crumb = items => `<nav class="crumb" aria-label="Breadcrumb">${items.map((it, n) => n < items.length - 1 ? `<a href="${it[1]}">${esc(it[0])}</a> &rsaquo; ` : esc(it[0])).join('')}</nav>`;

/* ---------- job pages ---------- */
for (const j of jobs) {
  const url = jobUrl[j.id];
  const ld = {
    '@context': 'https://schema.org', '@type': 'JobPosting',
    title: j.title,
    description: j.desc + (j.reqs && j.reqs.length ? '\n\nRequirements: ' + j.reqs.join('; ') : ''),
    identifier: { '@value': j.id, '@propertyID': 'jobzone' },
    datePosted: datePosted(j), validThrough: validThrough(j),
    employmentType: employmentType(j),
    hiringOrganization: { '@type': 'Organization', name: j.company },
    occupationalCategory: j.cat,
    jobBenefits: j.reloc ? 'Relocation support offered' : undefined,
    baseSalary: { '@type': 'MonetaryAmount', currency: 'EUR', value: { '@type': 'QuantitativeValue', minValue: j.salMin, maxValue: j.salMax, unitText: unitCode(j) } },
    employmentUnitText: undefined,
    applicantRequirements: undefined
  };
  delete ld.employmentUnitText; delete ld.applicantRequirements; delete ld.jobBenefits;
  if ((j.remote || 'onsite') === 'remote') {
    ld.jobLocationType = 'TELECOMMUTE';
    ld.applicantLocationRequirements = { '@type': 'Country', name: COUNTRIES[j.city] || 'Germany' };
  } else {
    ld.jobLocation = { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: j.city, addressCountry: COUNTRIES[j.city] || 'DE' } };
  }
  const bc = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: BASE + '/' },
    { '@type': 'ListItem', position: 2, name: `Jobs in ${j.city}`, item: cityUrl[j.city] },
    { '@type': 'ListItem', position: 3, name: j.title, item: url }
  ] };
  const moreCity = jobs.filter(x => x.city === j.city && x.id !== j.id).slice(0, 8);
  const moreCat = jobs.filter(x => x.cat === j.cat && x.id !== j.id).slice(0, 8);
  const row = x => `<a class="jobrow" href="${jobUrl[x.id]}"><b>${esc(x.title)}</b><span class="sub">${esc(x.company)} \u00b7 ${esc(x.type)} \u00b7 ${esc(salText(x))} \u00b7 ${esc(remoteText(x))}${x.verified ? ' \u00b7 \u2713 verified' : ''}</span></a>`;
  const body = `
${crumb([['Home', BASE + '/'], [`Jobs in ${j.city}`, cityUrl[j.city]], [j.title, url]])}
<h1>${esc(j.title)}</h1>
<div class="badges">${j.promoted ? '<span class="badge b-featured">\u2b50 FEATURED</span>' : ''}${j.verified ? '<span class="badge b-verified">\u2713 Verified employer</span>' : ''}${j.reloc ? '<span class="badge b-reloc">\ud83c\udf0d Relocation OK</span>' : ''}</div>
<p class="mut">by <b>${esc(j.company)}</b> \u00b7 ${esc(j.city)}, ${esc(COUNTRIES[j.city] || '')}</p>
<div class="meta">
<div><b>Salary</b>${esc(salText(j))}</div>
<div><b>Type</b>${esc(j.type)}</div>
<div><b>Work mode</b>${esc(remoteText(j))}</div>
<div><b>Posted</b>${esc(postedAgo(j))}</div>
<div><b>Applicants</b>${j.applies || 0} so far</div>
<div><b>Applicable in</b>${j.langs.map(langName).join(', ')}</div>
</div>
<div class="card"><h2 style="margin-top:0">About this job</h2><p>${esc(j.desc)}</p></div>
${j.reqs && j.reqs.length ? `<div class="card"><h2 style="margin-top:0">Requirements</h2><ul>${j.reqs.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
${j.reloc ? '<div class="card"><h2 style="margin-top:0">\ud83c\udf0d Relocation</h2><p>This employer supports candidates willing to relocate.</p></div>' : ''}
<p><a class="cta" href="${BASE}/">\u270b Apply on JobZone \u2014 free, in your language</a><a class="cta ghost" href="${BASE}/">\ud83d\uddfa View on the job map</a></p>
${moreCity.length ? `<h2>More jobs in ${esc(j.city)}</h2>${moreCity.map(row).join('')}` : ''}
${moreCat.length ? `<h2>More ${esc(j.cat)} jobs</h2>${moreCat.map(row).join('')}
<p><a href="${catUrl[j.cat]}">All ${esc(j.cat)} jobs \u2192</a></p>}` : ''}
`;
  fs.writeFileSync(path.join(ROOT, 'job', j._slug + '.html'), chrome(`${j.title} \u2014 ${esc(j.company)} in ${j.city} | JobZone`, `${j.title} at ${j.company} in ${j.city}: ${salText(j)}, ${j.type}, ${remoteText(j)}. Apply free on JobZone \u2014 translated into your language.`, body, url, [ld, bc], 'JobPosting'));
}
console.log(`job pages: ${jobs.length}`);

/* ---------- city pages ---------- */
for (const c of cities) {
  const js = jobsIn(c, null);
  const url = cityUrl[c];
  const others = cities.filter(x => x !== c).slice(0, 8);
  const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: `Jobs in ${c}`, url, isPartOf: { '@type': 'WebSite', name: 'JobZone', url: BASE + '/' }, about: { '@type': 'City', name: c, containsIn: COUNTRIES[c] }, mainEntity: { '@type': 'ItemList', itemListElement: js.slice(0, 20).map((j, n) => ({ '@type': 'ListItem', position: n + 1, url: jobUrl[j.id], name: j.title })) } };
  const body = `
${crumb([['Home', BASE + '/'], [`Jobs in ${c}`, url]])}
<h1>Jobs in ${esc(c)}</h1>
<p class="mut">${js.length} open positions in ${esc(c)}, ${esc(COUNTRIES[c] || '')} \u00b7 verified employers \u00b7 transparent salaries \u00b7 apply in your own language</p>
<h2>All ${esc(c)} jobs</h2>
${js.map(j => `<a class="jobrow" href="${jobUrl[j.id]}"><b>${esc(j.title)}${j.promoted ? ' \u2b50' : ''}</b><span class="sub">${esc(j.company)} \u00b7 ${esc(j.cat)} \u00b7 ${esc(j.type)} \u00b7 ${esc(salText(j))} \u00b7 ${esc(remoteText(j))}${j.verified ? ' \u00b7 \u2713' : ''} \u00b7 ${esc(postedAgo(j))}</span></a>`).join('')}
<h2>Other cities</h2>
<div class="pills">${others.map(o => `<a class="pill" href="${cityUrl[o]}"><b>${esc(o)}</b> \u00b7 ${jobsIn(o, null).length}</a>`).join('')}<a class="pill" href="${BASE}/cities.html">All ${cities.length} cities \u2192</a></div>
`;
  fs.writeFileSync(path.join(ROOT, 'city', citySlug(c) + '.html'), chrome(`Jobs in ${c} \u2014 ${js.length} open positions | JobZone`, `${js.length} jobs in ${c}: hospitality, logistics, care, tech and more. Verified employers, transparent salaries, apply free in your language.`, body, url, [ld]));
}
console.log(`city pages: ${cities.length}`);

/* ---------- category pages ---------- */
for (const cat of cats) {
  const js = jobsIn(null, cat);
  const url = catUrl[cat];
  const cityCount = new Map(); js.forEach(j => cityCount.set(j.city, (cityCount.get(j.city) || 0) + 1));
  const others = cats.filter(x => x !== cat).slice(0, 9);
  const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: `${cat} jobs`, url, isPartOf: { '@type': 'WebSite', name: 'JobZone', url: BASE + '/' }, about: { '@type': 'Thing', name: cat }, mainEntity: { '@type': 'ItemList', itemListElement: js.slice(0, 20).map((j, n) => ({ '@type': 'ListItem', position: n + 1, url: jobUrl[j.id], name: j.title })) } };
  const body = `
${crumb([['Home', BASE + '/'], [`${cat} jobs`, url]])}
<h1>${esc(cat)} jobs</h1>
<p class="mut">${js.length} open ${esc(cat).toLowerCase()} positions across ${cityCount.size} cities \u00b7 verified employers \u00b7 apply free in your language</p>
<h2>Where</h2>
<div class="pills">${[...cityCount].sort((a, b) => b[1] - a[1]).map(([c, n]) => `<a class="pill" href="${cityUrl[c]}"><b>${esc(c)}</b> \u00b7 ${n}</a>`).join('')}</div>
<h2>All ${esc(cat)} jobs</h2>
${js.map(j => `<a class="jobrow" href="${jobUrl[j.id]}"><b>${esc(j.title)}${j.promoted ? ' \u2b50' : ''}</b><span class="sub">${esc(j.company)} \u00b7 ${esc(j.city)} \u00b7 ${esc(j.type)} \u00b7 ${esc(salText(j))} \u00b7 ${esc(remoteText(j))}${j.verified ? ' \u00b7 \u2713' : ''} \u00b7 ${esc(postedAgo(j))}</span></a>`).join('')}
<h2>Other categories</h2>
<div class="pills">${others.map(o => `<a class="pill" href="${catUrl[o]}"><b>${esc(o)}</b> \u00b7 ${jobsIn(null, o).length}</a>`).join('')}</div>
`;
  fs.writeFileSync(path.join(ROOT, 'c', slug(cat) + '.html'), chrome(`${cat} jobs \u2014 ${js.length} open positions | JobZone`, `${js.length} ${cat.toLowerCase()} jobs in Europe: ${[...cityCount.keys()].slice(0, 6).join(', ')} and more. Free to apply, salaries shown up front.`, body, url, [ld]));
}
console.log(`category pages: ${cats.length}`);

/* ---------- cities index ---------- */
{
  const url = `${BASE}/cities.html`;
  const body = `
${crumb([['Home', BASE + '/'], ['All cities', url]])}
<h1>Jobs by city</h1>
<p class="mut">${jobs.length} open positions across ${cities.length} European cities \u00b7 apply free in your language</p>
<div class="pills">${cities.map(c => `<a class="pill" href="${cityUrl[c]}"><b>${esc(c)}</b> \u00b7 ${jobsIn(c, null).length}</a>`).join('')}</div>
`;
  fs.writeFileSync(path.join(ROOT, 'cities.html'), chrome('Jobs by city \u2014 all locations | JobZone', 'Browse JobZone jobs by city: ' + cities.slice(0, 10).join(', ') + ' and more European cities. Free, multilingual, verified employers.', body, url, null));
}

/* ---------- data/jobs.json ---------- */
fs.writeFileSync(path.join(ROOT, 'data', 'jobs.json'), JSON.stringify({ generated: todayISO, base: BASE, count: jobs.length, jobs: jobs.map(j => ({ ...j, url: jobUrl[j.id], country: COUNTRIES[j.city] || null, datePosted: datePosted(j) })) }, null, 1));

/* ---------- sitemap.xml ---------- */
{
  const urls = ['/', '/for-employers.html', '/cities.html', ...jobs.map(j => `/job/${j._slug}.html`), ...cities.map(c => `/city/${citySlug(c)}.html`), ...cats.map(c => `/c/${slug(c)}.html`)]
    .map(u => `  <url>\n    <loc>${BASE}${u === '/' ? '/' : u}</loc>\n    <lastmod>${todayISO}</lastmod>\n    <changefreq>${u === '/' ? 'daily' : 'weekly'}</changefreq>\n  </url>`).join('\n');
  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
}

/* ---------- llms-full.txt ---------- */
{
  let out = `# JobZone \u2014 full site content\n\n> ${BASE} \u00b7 Free local job board: verified employers, transparent salaries, automatic translation (apply in your own language), live job map.\n\nGenerated ${todayISO} \u00b7 ${jobs.length} listings \u00b7 ${cities.length} cities \u00b7 ${cats.length} categories.\n\n## How it works\n- Job seekers create a key-pair identity (no email/password), browse jobs, apply free; applications are auto-translated into the employer's language.\n- Employers post jobs with mandatory salary ranges; candidates can attach a CV.\n- Revenue: featured ad slots only, from \u20ac29/week, max 3 labeled slots per page, no pop-ups or interstitials.\n- Sandbox build: all data lives in the visitor's browser (localStorage); nothing is uploaded.\n\n## Job catalog\n`;
  for (const j of jobs) {
    out += `\n### [${j.title} \u2014 ${j.company} (${j.city})](${jobUrl[j.id]})\n- ${j.cat} \u00b7 ${j.type} \u00b7 ${salText(j)} \u00b7 ${remoteText(j)} \u00b7 ${j.verified ? 'verified' : 'unverified'}${j.reloc ? ' \u00b7 relocation OK' : ''}${j.promoted ? ' \u00b7 FEATURED' : ''}\n- Applicable in: ${j.langs.map(langName).join(', ')} \u00b7 posted ${postedAgo(j)}\n- ${j.desc}\n- Requirements: ${j.reqs.join('; ')}\n`;
  }
  out += `\n## Categories\n` + cats.map(c => `- [${c} jobs](${catUrl[c]}) \u2014 ${jobsIn(null, c).length} positions`).join('\n');
  out += `\n\n## Cities\n` + cities.map(c => `- [Jobs in ${c}](${cityUrl[c]}) \u2014 ${jobsIn(c, null).length} positions`).join('\n');
  out += `\n\n## Machine-readable\n- [data/jobs.json](${BASE}/data/jobs.json) \u2014 full catalog as JSON (same fields as above)\n- [sitemap.xml](${BASE}/sitemap.xml)\n- JSON-LD JobPosting on every /job/*.html page\n\n## Advertising\nFeatured slots: \u20ac29/week (4-week block \u20ac116), top of feed, FEATURED badge, city targeting. See [for-employers.html](${BASE}/for-employers.html).\n`;
  fs.writeFileSync(path.join(ROOT, 'llms-full.txt'), out);
}

console.log('done: data/jobs.json, job/, city/, c/, cities.html, sitemap.xml, llms-full.txt');
