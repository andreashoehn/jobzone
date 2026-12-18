#!/usr/bin/env python3
"""One-off structure probe for pilot sources — run before writing agent.py parsers."""
import urllib.request, gzip, re, json, sys
UA = {'User-Agent': 'JobZone/1.0 (+https://jobzone.pages.dev; contact 4k.film@gmail.com)'}

def get(u, timeout=25):
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=timeout)
        raw = r.read()
        if raw[:2] == b'\x1f\x8b':
            raw = gzip.decompress(raw)
        return raw.decode('utf-8', 'replace'), r.status
    except Exception as e:
        return None, str(e)

def locs_of(d):
    return [x.decode() for x in re.findall(rb'<loc>(.*?)</loc>', d.encode())]

# --- jobmensa ---
h, s = get('https://www.jobmensa.de/sitemaps/jobsearch_jobs.xml.gz')
print('== jobmensa sitemap', s, len(h or ''))
locs = locs_of(h or '')
print('locs:', len(locs), locs[:2])
if locs:
    u = locs[0]
    p, ps = get(u)
    print('job page', ps, len(p or ''))
    if p:
        hits = 0
        for m in re.finditer(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', p, re.S):
            try:
                j = json.loads(m.group(1))
                items = j if isinstance(j, list) else [j]
                for it in items:
                    t = it.get('@type', '') if isinstance(it, dict) else ''
                    if t == 'JobPosting':
                        hits += 1
                        for k in ['title', 'hiringOrganization', 'jobLocation', 'datePosted',
                                  'validThrough', 'baseSalary', 'employmentType', 'identifier']:
                            print('  ', k, '=', str(it.get(k))[:160])
                        print('   desc =', str(it.get('description', ''))[:200])
            except Exception as e:
                print('  ld parse fail', repr(e)[:60])
        if not hits:
            print('  no JobPosting; title:', re.search(r'<title>(.*?)</title>', p).group(1)[:90])
            print('  metas:', re.findall(r'property="(og:[a-z:]+)" content="([^"]{0,60})', p)[:6])

# --- jobs.de sitemap ---
for su in ['https://www.jobs.de/sitemap.xml', 'https://www.jobs.de/search/sitemap.xml']:
    h, s = get(su)
    print('== jobs.de', su, s, len(h or ''))
    if h and s == 200:
        ls = locs_of(h)
        print('  entries:', len(ls), ls[:3])

# --- interamt search probe ---
for u in ['https://www.interamt.de/suche.html?query=Berlin',
          'https://www.interamt.de/jobsuche.html?query=Berlin',
          'https://www.interamt.de/suche?query=Berlin']:
    h, s = get(u)
    print('== interamt', u, s, len(h or ''))
    if h and s == 200:
        print('  title:', (re.search(r'<title>(.*?)</title>', h).group(1)[:80] if re.search(r'<title>(.*?)</title>', h) else '?'))
        print('  json-ld?', 'ld+json' in h, '| job links:', len(re.findall(r'/job/|/jobs/|stellenangebot', h)))
        break

# --- BA jobsuche API probe ---
for u in ['https://www.arbeitsagentur.de/jobsuche/suche?was=Berlin&wo=Berlin',
          'https://rest.arbeitsagentur.de/jobsuche/jobinfo/v2/suche?was=Berlin&nachname=&anlage=',
          'https://www.arbeitsagentur.de/jobsuche/api/jobs?was=Berlin']:
    h, s = get(u)
    print('== BA', u[:70], s, len(h or ''))
    if h:
        print('  head:', h[:150].replace('\n', ' '))
        if 'json' in str(h[:200]).lower() or h.strip().startswith('{'):
            print('  JSON! keys:', list(json.loads(h).keys())[:10] if h.strip().startswith('{') else '')
