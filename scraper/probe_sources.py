#!/usr/bin/env python3
"""Source scouting probe 2026-12-19 — non-API candidates across Europe + UK.
Checks: robots.txt policy, sitemap existence/size, JSON-LD JobPosting on a sample job page.
Output: one summary line per candidate. Run: python3 probe_sources.py > probe_out.txt
"""
import urllib.request, urllib.error, gzip, re, json, sys, time

UA = {'User-Agent': 'JobZone/1.0 (+https://jobzone.pages.dev; contact 4k.film@gmail.com)'}

def get(u, timeout=12):
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=timeout)
        raw = r.read(3_000_000)
        if raw[:2] == b'\x1f\x8b': raw = gzip.decompress(raw)
        return raw.decode('utf-8', 'replace'), r.status
    except urllib.error.HTTPError as e:
        return None, e.code
    except Exception as e:
        return None, type(e).__name__

def locs_of(d):
    return [x.decode() for x in re.findall(rb'<loc>(.*?)</loc>', d.encode())]

JOB_PAT = re.compile(r'/job|/vacature|/annonce|/stellenanzeige|/impiego|/empleo|/praca|/oferta|'
                     r'/werk|/stelling|/arbeit|/occupazione|/emploi|/stellen|/jobbing|/jobb|/tyo', re.I)

def has_jobposting(page):
    for m in re.finditer(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', page, re.S):
        try:
            j = json.loads(m.group(1))
            items = j if isinstance(j, list) else [j]
            for it in items:
                if isinstance(it, dict) and it.get('@type') == 'JobPosting':
                    return True
        except Exception: pass
    return False

CANDIDATES = [
    # (name, country, base, sitemap_candidates)
    ('jobs.ac.uk',        'UK', 'https://www.jobs.ac.uk',
     ['https://www.jobs.ac.uk/sitemap.xml', 'https://www.jobs.ac.uk/sitemap_index.xml']),
    ('reed.co.uk',        'UK', 'https://www.reed.co.uk',
     ['https://www.reed.co.uk/sitemap.xml', 'https://www.reed.co.uk/sitemap_index.xml']),
    ('cv-library.co.uk',  'UK', 'https://www.cv-library.co.uk',
     ['https://www.cv-library.co.uk/sitemap.xml']),
    ('totaljobs.com',     'UK', 'https://www.totaljobs.com',
     ['https://www.totaljobs.com/sitemap.xml', 'https://www.totaljobs.com/robots.txt']),
    ('jobs.nhs.uk',       'UK', 'https://www.jobs.nhs.uk',
     ['https://www.jobs.nhs.uk/sitemap.xml']),
    ('jobserve.com',      'UK/EU', 'https://www.jobserve.com',
     ['https://www.jobserve.com/sitemap.xml', 'https://www.jobserve.com/gbs/sitemap.xml']),
    ('eures.europa.eu',   'EU', 'https://ec.europa.eu/eures',
     ['https://ec.europa.eu/eures/sitemap.xml']),
    ('france-travail.fr', 'FR', 'https://www.france-travail.fr',
     ['https://www.france-travail.fr/sitemap.xml']),
    ('apec.fr',           'FR', 'https://www.apec.fr',
     ['https://www.apec.fr/sitemap.xml']),
    ('hellowork.com',     'FR', 'https://hellowork.com',
     ['https://hellowork.com/sitemap.xml', 'https://hellowork.com/sitemap_index.xml']),
    ('nationalevacaturebank.nl', 'NL', 'https://www.nationalevacaturebank.nl',
     ['https://www.nationalevacaturebank.nl/sitemap.xml']),
    ('indeed.nl',         'NL', 'https://nl.indeed.com',
     ['https://nl.indeed.com/sitemap.xml']),
    ('infojobs.it',       'IT', 'https://www.infojobs.it',
     ['https://www.infojobs.it/sitemap.xml']),
    ('infojobs.es',       'ES', 'https://www.infojobs.es',
     ['https://www.infojobs.es/sitemap.xml', 'https://www.infojobs.net/sitemap.xml']),
    ('pracuj.pl',         'PL', 'https://www.pracuj.pl',
     ['https://www.pracuj.pl/sitemap.xml']),
    ('theprotocol.it',    'PL/EN', 'https://theprotocol.it',
     ['https://theprotocol.it/sitemap.xml']),
    ('karriere.at',       'AT', 'https://karriere.at',
     ['https://karriere.at/sitemap.xml', 'https://karriere.at/sitemap_index.xml']),
    ('jobs.ch',           'CH', 'https://www.jobs.ch',
     ['https://www.jobs.ch/sitemap.xml']),
    ('jobscout24.ch',     'CH', 'https://www.jobscout24.ch',
     ['https://www.jobscout24.ch/sitemap.xml']),
    ('finn.no',           'NO', 'https://www.finn.no',
     ['https://www.finn.no/sitemap.xml', 'https://www.finn.no/robots.txt']),
    ('arbetsformedlingen.se', 'SE', 'https://arbetsformedlingen.se',
     ['https://arbetsformedlingen.se/sitemap.xml']),
    ('vdab.be',           'BE', 'https://www.vdab.be',
     ['https://www.vdab.be/sitemap.xml']),
    ('steunbanen.be',     'BE', 'https://www.steunbanen.be',
     ['https://www.steunbanen.be/sitemap.xml']),
    ('indeed.fr',         'FR', 'https://fr.indeed.com',
     ['https://fr.indeed.com/sitemap.xml']),
]

for name, cc, base, sitemaps in CANDIDATES:
    row = [name, cc]
    # robots
    r, st = get(base + '/robots.txt')
    if st == 200 and r:
        sm_lines = re.findall(r'(?i)^sitemap:\s*(\S+)', r, re.M)
        job_dis = [l for l in r.splitlines() if l.lower().startswith('disallow') and JOB_PAT.search(l)]
        row.append('robots:OK' + (' smdecl=%d' % len(sm_lines) if sm_lines else '') +
                   (' jobdis=%d' % len(job_dis) if job_dis else ''))
        if sm_lines: sitemaps = list(dict.fromkeys(sm_lines[:3])) + [s for s in sitemaps if s not in sm_lines]
    else:
        row.append('robots:%s' % st)
    time.sleep(0.6)
    # sitemaps
    found = None; s2 = 'skipped'
    for sm in sitemaps[:4]:
        h, s2 = get(sm)
        if s2 == 200 and h and '<loc>' in h or (s2 == 200 and h and '<sitemap>' in h):
            n = len(locs_of(h))
            is_idx = '<sitemap>' in h
            found = (sm, n, is_idx, h)
            break
        time.sleep(0.4)
    if found:
        sm, n, is_idx, h = found
        row.append('sitemap:%s n=%d%s' % (sm.replace(base, ''), n, ' IDX' if is_idx else ''))
        # find a job url in first sub-sitemap if index
        probe_url = None
        ls = locs_of(h)
        job_locs = [u for u in ls if JOB_PAT.search(u)]
        if is_idx and job_locs:
            h2, s3 = get(job_locs[0]); 
            if s3 == 200 and h2:
                ls2 = [u for u in locs_of(h2) if JOB_PAT.search(u)]
                if ls2: probe_url = ls2[0]
        elif job_locs:
            probe_url = job_locs[0]
        if probe_url:
            time.sleep(0.6)
            p, s4 = get(probe_url)
            if s4 == 200 and p:
                row.append('jobpage:%d JSONLD=%s' % (s4, has_jobposting(p)))
            else:
                row.append('jobpage:%s' % s4)
        else:
            row.append('jobpage:none-found')
    else:
        row.append('sitemap:FAIL(%s)' % s2)
    print(' | '.join(row), flush=True)
    time.sleep(0.8)
