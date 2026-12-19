#!/usr/bin/env python3
"""Stage-2 probe: walk sitemap indexes of promising candidates, find job-feed sitemaps,
sample a job page, report JSON-LD vs plain-HTML parseability."""
import urllib.request, urllib.error, gzip, re, json, time

UA = {'User-Agent': 'JobZone/1.0 (+https://jobzone.pages.dev; contact 4k.film@gmail.com)'}

def get(u, timeout=15):
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=timeout)
        raw = r.read(4_000_000)
        if raw[:2] == b'\x1f\x8b': raw = gzip.decompress(raw)
        return raw.decode('utf-8', 'replace'), r.status
    except urllib.error.HTTPError as e:
        return None, e.code
    except Exception as e:
        return None, type(e).__name__

def locs_of(d):
    return [x.decode() for x in re.findall(rb'<loc>(.*?)</loc>', d.encode())]

JOBY = re.compile(r'job|vacature|stelling|occupation|stelle|impiego|emploi|arbeit|praca|oferta|jobb|tyo|werk|career|carriere|annonce', re.I)

def jobpage_report(url):
    p, s = get(url)
    if s != 200 or not p: return 'jobpage:%s' % s
    ld = False
    for m in re.finditer(r'<script[^>]*ld\+json[^>]*>(.*?)</script>', p, re.S):
        try:
            j = json.loads(m.group(1))
            for it in (j if isinstance(j, list) else [j]):
                if isinstance(it, dict) and it.get('@type') == 'JobPosting': ld = True
        except Exception: pass
    meta = {'og:title': bool(re.search(r'property="og:title"', p)),
            'salary-ish': bool(re.search(r'(?i)salar|gehalt|lohn|salary|pay|€/y|£', p))}
    t = re.search(r'<title>(.*?)</title>', p, re.S)
    return 'jobpage:200 JSONLD=%s meta=%s title=%s' % (ld, meta, (t.group(1).strip()[:70] if t else '?'))

SITES = [
    ('reed.co.uk',      'https://www.reed.co.uk/sitemap.xml'),
    ('jobs.ac.uk',      'https://www.jobs.ac.uk/sitemapindex.xml'),
    ('karriere.at',     'https://www.karriere.at/sitemaps-https.xml'),
    ('finn.no',         'https://www.finn.no/sitemap.xml'),
    ('arbetsformedlingen.se', 'https://arbetsformedlingen.se/sitemap.xml'),
    ('pracuj.pl',       'https://www.pracuj.pl/SiteMaps/SearchedOffers/City.index.xml'),
    ('jobs.ch',         'https://www.jobs.ch/sitemaps/jobs/de/sitemap.xml'),
    ('vdab.be',         'https://www.vdab.be/sitemap.xml'),
    ('nationalevacaturebank.nl', 'https://www.nationalevacaturebank.nl/carriere/sitemap.xml'),
    ('theprotocol.it',  'https://theprotocol.it/sitemap_index.xml'),
]

for name, idx in SITES:
    print('=== %s (%s)' % (name, idx), flush=True)
    h, st = get(idx)
    if st != 200 or not h:
        print('  index FAIL %s' % st, flush=True); continue
    subs = locs_of(h)
    print('  index entries: %d' % len(subs), flush=True)
    job_subs = [u for u in subs if JOBY.search(u)]
    print('  job-ish subs: %d -> %s' % (len(job_subs), job_subs[:5]), flush=True)
    # walk up to 2 job-ish subs
    for su in (job_subs or subs)[:2]:
        h2, s2 = get(su)
        if s2 != 200 or not h2:
            print('    sub %s -> %s' % (su[:80], s2), flush=True); continue
        ls = locs_of(h2)
        print('    sub %s -> %d locs, samples: %s' % (su.replace('https://', '')[:70], len(ls), ls[:3]), flush=True)
        jl = [u for u in ls if JOBY.search(u)] or ls
        if jl: print('   ', jobpage_report(jl[0]), flush=True)
        time.sleep(0.8)
    time.sleep(0.8)
