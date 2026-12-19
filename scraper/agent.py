#!/usr/bin/env python3
"""JobZone data agent — validates the European source registry, scrapes the
Berlin pilot (DE), merges into data/scraped.json, reports, commits locally.

Self-improving:
- state.json: per-source passes, jobsNew, failStreak with exponential
  backoff (1h/6h/24h/72h), discovered URL patterns
- robots.txt respected (incl. Crawl-delay); blocked hosts skipped
- regression alerts: a source that delivered before but now yields 0 is
  flagged in REPORT.md
- per-country quota tracking vs sources.json targets
- per-source time budgets: a slow host never stalls the whole pass

Usage:
  python3 agent.py --pass [--smoke] [--no-git] [--limit-hosts N]
  python3 agent.py --loop 6 [--smoke] [--no-git]

Rules (see AGENT.md): robots.txt + Crawl-delay honored, honest UA with
contact, no logins/keys scraping/ToS circumvention, board only — no
censorship (RU/UA/TR included), no visa or legal advice.
"""
import argparse, datetime, gzip, hashlib, html as htmllib, json, os, re, subprocess, sys, time
import urllib.error, urllib.parse, urllib.request
from urllib.robotparser import RobotFileParser

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
REG_PATH = os.path.join(HERE, 'sources.json')
STATE_PATH = os.path.join(HERE, 'state.json')
KEYS_PATH = os.path.join(HERE, 'keys.json')
REPORT_PATH = os.path.join(HERE, 'REPORT.md')
FEED_PATH = os.path.join(ROOT, 'data', 'scraped.json')

UA = 'JobZone/1.0 (+https://jobzone.pages.dev; job-board aggregator; contact 4k.film@gmail.com)'
PILOT_CITY = 'Berlin'
# 2026-12-18: city + country expansion (Andreas: "spread out to the next cities, next countries")
# 2026-12-18 (Andreas: hourly, spread over Europe): full German city rotation —
# BA serves the biggest job market key-free; 21 cities ≈ 1 day of passes.
BA_CITIES = ['Berlin', 'München', 'Köln', 'Hamburg', 'Frankfurt am Main', 'Stuttgart',
             'Düsseldorf', 'Leipzig', 'Dortmund', 'Essen',
             'Bremen', 'Dresden', 'Hannover', 'Nürnberg', 'Duisburg',
             'Bochum', 'Wuppertal', 'Bielefeld', 'Bonn', 'Münster',
             'Karlsruhe', 'Augsburg', 'Wiesbaden', 'Rostock', 'Chemnitz',
             'Kiel', 'Halle', 'Magdeburg', 'Freiburg', 'Krefeld',
             'Mainz', 'Erfurt', 'Saarbrücken', 'Regensburg', 'Ingolstadt']

def _rotate(key, options):
    """Round-robin through options, persisted in state.json['rotations']."""
    r = state.setdefault('rotations', {}).setdefault(key, {'i': 0})
    opt = options[int(r.get('i', 0)) % len(options)]
    r['i'] = int(r.get('i', 0)) + 1
    save_state()
    return opt

# 2026-12-19 (Andreas): "max feed can be the capacity of our database — 3000 was for the json."
# D1 free tier = 5 GB storage ≈ ~3M job rows (~1.4 KB/row) → the database is NOT the binding
# limit at our scale. While the app merges scraped.json on load, the practical ceiling is the
# Pages asset limit (25 MB/file ≈ 15–19k jobs @ ~1.3 KB); sources.json meta.target_total =
# 15000 (band 10k–20k) → MAX_FEED = 15000 as the safety valve. KEEP_DAYS=10 self-regulates
# the feed to ~4–9k (inflow × 10d), so the cap stays idle — "once reached we only add new
# when old are outdated". When the app reads D1 directly (Phase B), the DB becomes the limit
# and this valve can be removed. Env override: JOBZONE_MAX_FEED.
MAX_FEED = int(os.environ.get('JOBZONE_MAX_FEED', '15000'))
KEEP_DAYS = 10  # 2026-12-19 (Andreas): was 30 — "only add new when old are outdated"
MAX_AGE_DAYS = 180
HOST_DELAY = 1.0
CRAWL_DELAY = {}
_lastreq = {}
_robots = {}

def now_iso(): return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
def today(): return datetime.date.today().isoformat()

def load_json(p, default):
    try:
        with open(p) as f: return json.load(f)
    except Exception: return default

reg = load_json(REG_PATH, {'countries': {}})
state = load_json(STATE_PATH, {'sources': {}, 'patterns': {}, 'runs': 0, 'lastRun': None})
keys = load_json(KEYS_PATH, {})
# CI fallback: keys.json is gitignored, so GitHub Actions passes keys via secrets → env vars
if os.environ.get('ADZUNA_APP_ID') and os.environ.get('ADZUNA_APP_KEY'):
    keys.setdefault('adzuna', {})['id'] = keys.get('adzuna', {}).get('id') or os.environ['ADZUNA_APP_ID']
    keys['adzuna']['key'] = keys.get('adzuna', {}).get('key') or os.environ['ADZUNA_APP_KEY']
if os.environ.get('JOOBLE_KEY'):
    keys.setdefault('jooble', {})['key'] = keys.get('jooble', {}).get('key') or os.environ['JOOBLE_KEY']
if os.environ.get('CLEANJOBDATA_API_KEY') or os.environ.get('CLEANJOBDATA_KEY'):
    keys.setdefault('cleanjobdata', {})['key'] = (keys.get('cleanjobdata', {}).get('key')
        or os.environ.get('CLEANJOBDATA_API_KEY') or os.environ.get('CLEANJOBDATA_KEY'))

def save_state():
    state['lastRun'] = now_iso()
    tmp = STATE_PATH + '.tmp'
    with open(tmp, 'w') as f: json.dump(state, f, indent=1, ensure_ascii=False)
    os.replace(tmp, STATE_PATH)

def save_registry():
    tmp = REG_PATH + '.tmp'
    with open(tmp, 'w') as f: json.dump(reg, f, indent=1, ensure_ascii=False)
    os.replace(tmp, REG_PATH)

def sstate(cc, name):
    return state['sources'].setdefault(cc + '|' + name,
        {'passes': 0, 'jobsNew': 0, 'jobsTotal': 0, 'failStreak': 0,
         'backoffUntil': None, 'lastError': None, 'lastRun': None})

def apply_backoff(st):
    n = st.get('failStreak', 0)
    if n >= 1:
        hours = [1, 6, 24, 72][min(n - 1, 3)]
        st['backoffUntil'] = time.time() + hours * 3600
        st['backoffH'] = hours

def log(msg): print('[agent] ' + str(msg), flush=True)

# ---------- polite HTTP: per-host throttle + gzip + retry ----------
def http_get(url, timeout=30, retries=1, binary=False, headers=None):
    host = urllib.parse.urlsplit(url).netloc
    delay = max(HOST_DELAY, CRAWL_DELAY.get(host, 0.0))
    wait = delay - (time.time() - _lastreq.get(host, 0))
    if wait > 0: time.sleep(wait)
    _lastreq[host] = time.time()
    last_err = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Encoding': 'gzip', **(headers or {})})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = r.read()
                if raw[:2] == b'\x1f\x8b': raw = gzip.decompress(raw)
                return (raw if binary else raw.decode('utf-8', 'replace')), r.status
        except Exception as e:
            last_err = e
            if attempt < retries: time.sleep(2 * (attempt + 1))
    return None, last_err

def http_post(url, payload, timeout=30):
    try:
        req = urllib.request.Request(url, data=payload,
            headers={'User-Agent': UA, 'Content-Type': 'application/json'})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            if raw[:2] == b'\x1f\x8b': raw = gzip.decompress(raw)
            return raw.decode('utf-8', 'replace'), r.status
    except Exception as e:
        return None, e

def robots_info(url):
    """Parse robots.txt once per host → (can_fetch, crawl_delay, sitemap_urls)."""
    sp = urllib.parse.urlsplit(url)
    host = sp.netloc
    if host in _robots: return _robots[host]
    can, delay, sitemaps = True, 0.0, []
    data, _st = http_get(sp.scheme + '://' + sp.netloc + '/robots.txt', timeout=15)
    if isinstance(data, str):
        rp = RobotFileParser()
        rp.parse(data.splitlines())
        try: can = rp.can_fetch(UA, url)
        except Exception: can = True
        for line in data.splitlines():
            ll = line.strip().lower()
            if ll.startswith('crawl-delay'):
                try: delay = float(line.split(':', 1)[1])
                except Exception: pass
            elif ll.startswith('sitemap:'):
                sitemaps.append(line.split(':', 1)[1].strip())
    CRAWL_DELAY[host] = delay
    _robots[host] = (can, delay, sitemaps)
    if delay: log('robots: ' + host + ' crawl-delay=' + str(delay))
    return _robots[host]

# ---------- parse + normalize ----------
def strip_html(s): return htmllib.unescape(re.sub(r'<[^>]+>', ' ', s or '')).strip()
def collapse(s): return re.sub(r'\s+', ' ', s or '').strip()

NUMPAT = r'\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d+(?:[.,]\d{1,2})?'
def parse_salary_text(t):
    if not t: return None
    t = str(t).strip()
    if not re.search(r'\d', t) or 'KEINE' in t.upper() or 'VERHANDL' in t.upper(): return None
    # normalize BEFORE number extraction: "555 000" → "555000" (NO/SE/CH style)
    t = re.sub(r'(?<=\d)[ \u00a0\u2009](?=\d{3}(?!\d))', '', t)
    def f(x):
        x = x.strip()
        # thousands separators: "1 050 000" (NO/SE/CH) → 1050000
        x = re.sub(r'(?<=\d)[ \u00a0\u2009](?=\d{3}(?!\d))', '', x)
        if re.match(r'^\d{1,3}(\.\d{3})+(,\d{2})?$', x): x = x.replace('.', '').replace(',', '.')
        else: x = x.replace(',', '.')
        try: return float(x)
        except Exception: return None
    vals = [v for v in (f(n) for n in re.findall(NUMPAT, t)[:2]) if v is not None and v > 0]
    if not vals: return None
    lo, hi = min(vals), max(vals)
    tl = t.lower()
    # nordic/danish currency → € (approx rates, Dec 2026; JobZone displays in €)
    if re.search(r'\b(nok|kr)\b', tl): lo, hi = lo * 0.0855, hi * 0.0855
    elif re.search(r'\bsek\b', tl): lo, hi = lo * 0.0893, hi * 0.0893
    elif re.search(r'\bdkk\b', tl): lo, hi = lo * 0.134, hi * 0.134
    lo, hi = round(lo, -1), round(hi, -1)
    if re.search(r'(stunde|/h\b|std\b|hour)', tl): unit = '€/h'
    elif re.search(r'(monat|month|/mo\b)', tl): unit = '€/mo'
    elif re.search(r'(jahr|year|/y\b)', tl): unit = '€/y'
    elif lo >= 500: unit = '€/mo'
    else: unit = '€/h'
    return lo, hi, unit

def parse_salary_ld(bs):
    if not bs: return None
    if isinstance(bs, (int, float)): return (float(bs), float(bs), '€/mo')
    if isinstance(bs, str): return parse_salary_text(bs)
    if isinstance(bs, dict):
        v = bs.get('value')
        if isinstance(v, dict):
            sv = v.get('value')
            if isinstance(sv, str):  # e.g. finn.no: "1 050 000 - 1 150 000 kr"
                r = parse_salary_text(sv + ' ' + str(v.get('unitText') or ''))
                if r: return r
            mn, mx = v.get('minValue'), v.get('maxValue')
            if mn is not None or mx is not None:
                lo = float(mn if mn is not None else mx); hi = float(mx if mx is not None else mn)
                u = str(v.get('unitText', '')).upper()
                unit = '€/h' if 'HOUR' in u else '€/mo' if 'MONTH' in u else '€/y' if 'YEAR' in u else ('€/mo' if lo >= 500 else '€/h')
                return lo, hi, unit
        r = parse_salary_text(str(v or ''))
        if r: return r
    return None

CAT_RULES = [
 ('Care', r'pflege|care|nurse|erzieher|betreuer|sozial|geriat|krankenhaus|altenhilfe|hebamme|kindergarten|kita|pädagog'),
 ('Cleaning', r'reinigung|cleaning|housekeeping|putzkraft|gebaeudereinigung|gebäudereinigung'),
 ('Security', r'sicherheits|security|werkschutz|observ|schutzaufseher|überwachung'),
 ('Logistics', r'logistik|lager|warehouse|lkw|fahrer|driver|transport|spedite|kommissionier|zustell|kurier|verpack|fulfillment|supply chain|lagerhalt'),
 ('Tech', r'\bit\b|software|entwickl|developer|engineer|informatik|programmier|daten|data|digital|cloud|systemhaus|netzwerk|python|web|it-systemler'),
 ('Trades', r'handwerk|elektriker|elektroniker|monteur|mechaniker|schlosser|tischler|schreiner|installateur|heizung|sanitär|sanitaer|kfz|hochbau|zimmerer|dachdeck|maler|tzr|bauleitung|gewerk'),
 ('Hospitality', r'hotel|restaurant|gast|kellner|cook|chef|küche|koche|köche|barista|servicekraft|tourismus|gastronom|housekeeping|nköche|köchin'),
 ('Retail', r'verkaufs|retail|einzelhandel|cashier|verkäufer|filiale|außendienst|sales|handels|market|fachverkäufer'),
 ('Customer service', r'customer|kundenber|kundenbetreuer|call ?center|kundenservice|support|servicemitarbeiter'),
 ('Office', r'büro|office|admin|sekretär|sachbearbeit|empfang|reception|buchhaltung|verwaltung|backoffice|assistenz|marketing|kaufmänn|schreibkraft|datenbank'),
]
def map_cat(*texts):
    t = ' '.join(str(x or '') for x in texts).lower()
    for cat, pat in CAT_RULES:
        if re.search(pat, t): return cat
    return 'other'

def map_type_ld(et):
    et = str(et or '').upper()
    if 'PART_TIME' in et: return 'Part-time'
    if 'CONTRACTOR' in et or 'FREELANCE' in et or 'TEMPORARY' in et: return 'Freelance'
    if 'FULL_TIME' in et or 'INTERN' in et or 'GRADUATE' in et: return 'Full-time'
    return None

def map_type_text(t):
    t = (t or '').lower()
    if 'teilzeit' in t or 'part-time' in t or 'part time' in t or 'minijob' in t or 'geringfügig' in t: return 'Part-time'
    if 'freelance' in t or 'freiberuf' in t or 'selbstständig' in t: return 'Freelance'
    if 'agentur' in t or 'zeitarbeit' in t: return 'Agency'
    return 'Full-time'

def days_since(iso):
    if not iso: return 0
    try:
        d = datetime.datetime.fromisoformat(str(iso).replace('Z', '+00:00'))
        if d.tzinfo is None: d = d.replace(tzinfo=datetime.timezone.utc)
        return max(0, (datetime.datetime.now(datetime.timezone.utc) - d).days)
    except Exception: return 0

def make_job(title, company, city, desc, url, source, country, posted_iso=None,
             sal=None, rtype='Full-time', remote='onsite', cat_text='', langs=None):
    title = collapse(title)[:120]; company = collapse(company)[:80]
    desc = collapse(desc)[:2000]; city = collapse(city)[:60]
    if not title or not company or not city or len(desc) < 60: return None  # quality gate
    if posted_iso and days_since(posted_iso) > MAX_AGE_DAYS: return None    # stale listing
    # stable id: hash the immutable ad URL, not volatile title/company/city text
    # (2026-12-19: id scheme change ends the drift that broke pass 34; fallback
    # keeps old behaviour for the (nonexistent-per-feed-audit) url-less case)
    idkey = url if url else (title + '|' + company + '|' + city)
    jid = 'sc-' + hashlib.sha1((source + '|' + idkey).encode()).hexdigest()[:16]
    j = {'id': jid, 'title': title, 'company': company, 'city': city,
         'cat': map_cat(cat_text or title, desc), 'type': rtype, 'remote': remote,
         'salNeg': sal is None, 'posted': days_since(posted_iso), 'applies': 0,
         'verified': False, 'reloc': False, 'langs': langs or [], 'desc': desc,
         'reqs': [], 'url': url or None, 'source': source, 'country': country,
         'scrapedAt': now_iso(), 'promoted': False}
    if sal: j['salMin'], j['salMax'], j['unit'] = sal[0], sal[1], sal[2]
    return j

def ld_jobposts(html_text):
    out = []
    for m in re.finditer(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', html_text, re.S):
        try: j = json.loads(m.group(1))
        except Exception: continue
        stack = j if isinstance(j, list) else [j]
        while stack:
            it = stack.pop()
            if not isinstance(it, dict): continue
            t = it.get('@type'); ts = [str(x) for x in (t if isinstance(t, list) else [t])]
            if 'JobPosting' in ts: out.append(it)
            g = it.get('@graph')
            if isinstance(g, list): stack.extend(g)
            # some sites wrap the schema in a container object (e.g. finn.no:
            # {"script:ld+json": {...}}) — descend into dict values when the
            # node itself carries no @type/@graph
            if not isinstance(it.get('@type'), (str, list)) and '@graph' not in it:
                vals = [v for v in it.values() if isinstance(v, dict)]
                if 1 <= len(vals) <= 3: stack.extend(vals)
    return out

def ld_to_job(ld, url, source, country, city_filter=None):
    try:
        vt = str(ld.get('validThrough') or '')
        if vt and vt < today(): return None  # only expire postings that actually carry validThrough
    except Exception: pass
    org = ld.get('hiringOrganization') or {}
    company = org.get('name') if isinstance(org, dict) else str(org)
    jl = ld.get('jobLocation')
    if isinstance(jl, dict): jl = [jl]
    city = ''
    for loc in (jl or []):
        addr = (loc or {}).get('address') or {}
        al = addr.get('addressLocality') if isinstance(addr, dict) else ''
        if isinstance(al, list): al = al[0] if al else ''
        if al: city = str(al); break
    desc = strip_html(str(ld.get('description') or ''))
    if city_filter and city_filter.lower() not in (city + ' ' + str(ld.get('title') or '') + ' ' + desc[:300]).lower():
        return None
    rtype = map_type_ld(ld.get('employmentType')) or map_type_text(desc[:400])
    remote = 'remote' if re.search(r'\b(remote|home office|telework|homeoffice)', desc[:600], re.I) else 'onsite'
    langs = ['de'] if country == 'DE' else []
    return make_job(ld.get('title'), company, city, desc, url, source, country,
                    posted_iso=ld.get('datePosted'), sal=parse_salary_ld(ld.get('baseSalary')),
                    rtype=rtype, remote=remote,
                    cat_text=str(ld.get('title') or '') + ' ' + desc[:300], langs=langs)

# ---------- source scrapers ----------
def robots_ok(url): return robots_info(url)[0]

def scrape_ba(city=PILOT_CITY, max_pages=12, deadline=None):
    """Bundesagentur für Arbeit: search page embeds the full result JSON
    (suchergebnis.ergebnisliste). No key needed."""
    jobs, fetched, pages_done = [], 0, 0
    base = 'https://www.arbeitsagentur.de/jobsuche/suche?was=' + urllib.parse.quote(city)
    if not robots_ok(base + '&page=1'): return [], 'robots-blocked', 0
    for page in range(1, max_pages + 1):
        if deadline and time.time() > deadline: break
        data, st = http_get(base + '&page=' + str(page))
        if not data:
            log('BA page %s failed: %s' % (page, st)); break
        pages_done = page
        se = None
        for m in re.finditer(r'<script[^>]*type="application/json"[^>]*>(.*?)</script>', data, re.S):
            try: j = json.loads(m.group(1))
            except Exception: continue
            cand = j.get('suchergebnis') if isinstance(j, dict) else None
            if isinstance(cand, dict): se = cand; break
        items = (se or {}).get('ergebnisliste') or []
        if se:
            state['patterns'].setdefault('ba', {})
            state['patterns']['ba']['maxErgebnisse'] = se.get('maxErgebnisse')
            state['patterns']['ba']['pageSize'] = se.get('size')
        for it in items:
            fetched += 1
            j2 = ba_item_to_job(it)
            if j2: jobs.append(j2)
        if not items: break
    return jobs, 'ok', pages_done

def ba_item_to_job(it):
    title = strip_html(str(it.get('stellenangebotsTitel') or ''))
    firma = it.get('firma')
    company = str((firma or {}).get('name') or firma or '') if isinstance(firma, dict) else str(firma or '')
    locs = it.get('stellenlokationen') or [{}]
    addr = (locs[0] or {}).get('adresse') or {}
    ort = str(addr.get('ort') or ''); region = str(addr.get('region') or '')
    # 2026-12-18: was Berlin-only — now accepts any city (BA_CITIES rotation feeds the query)
    if not (ort or region): return None
    sal = parse_salary_text(str(it.get('verguetungsangabe') or ''))
    remote = 'remote' if it.get('homeofficemoeglich') else 'onsite'
    if it.get('arbeitszeitVollzeit'): rtype = 'Full-time'
    elif it.get('istGeringfuegigeBeschaeftigung') or any(str(k).startswith('arbeitszeitTeilzeit') and it.get(k) for k in it): rtype = 'Part-time'
    else: rtype = map_type_text(title)
    start = str((it.get('eintrittszeitraum') or {}).get('von') or '')
    verg = str(it.get('verguetungsangabe') or '')
    parts = [title + ' — ' + company + (', ' + ort if ort else '') + '.',
             ('Beruf: ' + str(it.get('hauptberuf')) + '.' if it.get('hauptberuf') else ''),
             rtype + (' in ' + ort if ort else '') + '.',
             ('Einstieg: ' + start + '.' if start else ''),
             ('Gehaltsangabe: ' + verg + '.' if verg and 'KEINE' not in verg.upper() else 'Gehalt: Verhandlungsbasis.')]
    if remote == 'remote': parts.append('Remote-Option möglich.')
    parts.append('Quelle: Bundesagentur für Arbeit' + (' (Ref. ' + str(it.get('referenznummer')) + ')' if it.get('referenznummer') else '') + '.')
    desc = ' '.join(p for p in parts if p)
    refnr = str(it.get('referenznummer') or '')
    ext = str(it.get('externeURL') or '')
    # BA-portal jobs without an external link: deep link to the BA jobdetail page
    url = ext if ext else ('https://www.arbeitsagentur.de/jobsuche/jobdetail/' + refnr if refnr else '')
    return make_job(title, company, ort or region, desc, url,
                    'arbeitsagentur.de', 'DE',
                    posted_iso=it.get('datumErsteVeroeffentlichung'), sal=sal,
                    rtype=rtype, remote=remote,
                    cat_text=title + ' ' + str(it.get('hauptberuf') or '') + ' ' + desc,
                    langs=['de'])

def scrape_ld_sitemap(sitemap_url, url_filter, source, country, max_fetches, deadline=None, city_filter=None, sort_key=None):
    """Generic: sitemap → URLs → fetch pages → JobPosting JSON-LD."""
    jobs, fetched = [], 0
    if not robots_ok(sitemap_url): return [], 'robots-blocked'
    data, st = http_get(sitemap_url)
    if not data:
        data, st = http_get(sitemap_url + '.gz')
    if not data: return [], 'sitemap failed: ' + str(st)
    locs = re.findall(r'<loc>(.*?)</loc>', data)
    urls = [u for u in locs if url_filter(u)]
    state['patterns'].setdefault(source, {})['sitemapUrls'] = len(urls)
    if sort_key: urls.sort(key=sort_key)
    seen = set()
    for u in urls:
        if u in seen: continue
        seen.add(u)
        if fetched >= max_fetches: break
        if deadline and time.time() > deadline: break
        data, st = http_get(u)
        if not data: continue
        fetched += 1
        for ld in ld_jobposts(data):
            j = ld_to_job(ld, u, source, country, city_filter=city_filter)
            if j:
                jobs.append(j); break
    return jobs, 'ok'

def nextdata_to_job(c, url, source, country, city_filter=None):
    """jobs.de __NEXT_DATA__ → job dict. Verified 2026-12-18 on a live page:
    props.pageProps.data.jobByPath.content carries title/organization/description(HTML)/
    location[]/address[]/region[]/published/employmentType[]/schemaOrgSalary/isFeatured.
    The old JSON-LD path never matched: jobs.de emits Organization ld+json only."""
    try:
        city = ''
        for loc in (c.get('location') or []):
            if isinstance(loc, dict):
                city = str(loc.get('locality') or loc.get('addressLocality') or '')
                if city: break
        if not city:
            for a in (c.get('address') or []):
                city = str(a).split(',')[0].strip()
                if city: break
        if not city:
            for rg in (c.get('region') or []):
                if isinstance(rg, dict):
                    city = str(rg.get('label') or '')
                    if city: break
        desc = strip_html(str(c.get('description') or ''))
        if city_filter and city_filter.lower() not in (city + ' ' + str(c.get('title') or '') + ' ' + desc[:300]).lower():
            return None
        sal = None
        so = c.get('schemaOrgSalary') or {}
        if so.get('minValue') is not None:
            sal = (so['minValue'], so.get('maxValue'), str(so.get('unitText') or 'YEAR').lower())
        types = ' '.join(str(t.get('label') or '') for t in (c.get('employmentType') or []) if isinstance(t, dict))
        remote = 'remote' if (c.get('remoteOptions') or re.search(r'\b(remote|home office|telearbeit|homeoffice)', desc[:600], re.I)) else 'onsite'
        j = make_job(c.get('title'), c.get('organization'), city, desc, url, source, country,
                     posted_iso=c.get('published'), sal=sal,
                     rtype=map_type_text(types or desc[:400]) or 'Full-time', remote=remote,
                     cat_text=str(c.get('title') or '') + ' ' + types + ' ' + desc[:300],
                     langs=['de'] if country == 'DE' else [])
        if j and (c.get('isFeatured') or c.get('isTopJob')): j['promoted'] = True
        return j
    except Exception:
        return None

def scrape_jobsde(max_fetches=60, deadline=None, city=None):
    """jobs.de: newest-first sitemap scan → __NEXT_DATA__ extractor.
    2026-12-18: page 1 holds the OLDEST listings (published ~2025-04, all filtered
    stale); fresh jobs live on high page numbers (page 34 lastmod = yesterday).
    Scan descends from the last page, <lastmod>-pre-filters for freshness, and
    resumes mid-page via state offset so passes never re-fetch the same URLs.
    city=None → nationwide: BA already does city rotation, jobs.de fills breadth."""
    st_pat = state['patterns'].setdefault('jobs.de', {})
    if not st_pat.get('pages'):
        idx, _ = http_get('https://www.jobs.de/sitemap.xml')
        st_pat['pages'] = len(re.findall(r'sitemap\.xml\?page=\d+', idx or '')) or 40
        st_pat['page'] = st_pat['pages']; st_pat['offset'] = 0
        log('jobs.de: %d sitemap pages discovered' % st_pat['pages'])
    need = max_fetches * 4
    fresh, page, scanned = [], st_pat.get('page') or st_pat['pages'], 0
    while page >= 1 and len(fresh) < need and scanned < 4:
        if deadline and time.time() > deadline: break
        data, _ = http_get('https://www.jobs.de/sitemap.xml?page=%d' % page)
        locs = re.findall(r'<loc>(.*?)</loc>', data or '')
        lms = re.findall(r'<lastmod>(.*?)</lastmod>', data or '')
        if len(locs) != len(lms): lms = [''] * len(locs)
        scanned += 1
        i = st_pat.get('offset', 0) if page == st_pat.get('page') else 0
        while i < len(locs) and len(fresh) < need:
            if '/job/' in locs[i]:
                try: ok = not lms[i] or days_since(lms[i]) <= MAX_AGE_DAYS
                except Exception: ok = True
                if ok: fresh.append(locs[i])
            i += 1
        st_pat['page'] = page; st_pat['offset'] = i
        if i >= len(locs):
            page -= 1; st_pat['offset'] = 0
        elif len(fresh) >= need:
            break
    if page < 1:
        st_pat['page'] = st_pat['pages']; st_pat['offset'] = 0
    log('jobs.de: %d fresh URLs (page %d, offset %d, %d pages scanned)' % (len(fresh), st_pat.get('page', 0), st_pat.get('offset', 0), scanned))
    jobs, fetched = [], 0
    for u in fresh:
        if fetched >= max_fetches: break
        if deadline and time.time() > deadline: break
        data, st = http_get(u)
        if not data: continue
        fetched += 1
        m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', data, re.S)
        if not m: continue
        try:
            content = json.loads(m.group(1))['props']['pageProps']['data']['jobByPath']['content']
        except Exception:
            continue
        j = nextdata_to_job(content, u, 'jobs.de', 'DE', city_filter=city)
        if j: jobs.append(j)
    log('jobs.de: kept %d of %d fetched' % (len(jobs), fetched))
    return jobs, 'ok'

def scrape_ld_sitemap_filtered(job_urls, source, country, max_fetches, deadline, city):
    jobs, fetched, seen = [], 0, set()
    for u in job_urls:
        if u in seen: continue
        seen.add(u)
        if fetched >= max_fetches: break
        if deadline and time.time() > deadline: break
        data, st = http_get(u)
        if not data: continue
        fetched += 1
        for ld in ld_jobposts(data):
            j = ld_to_job(ld, u, source, country, city_filter=city)
            if j:
                jobs.append(j); break
    return jobs, 'ok'

def scrape_jobmensa(max_fetches=60, deadline=None, city=PILOT_CITY):
    """jobmensa.de: sitemap.gz → job URLs (Berlin slugs first) → JSON-LD."""
    data, st = http_get('https://www.jobmensa.de/sitemaps/jobsearch_jobs.xml.gz')
    if not data: return [], 'sitemap failed: ' + str(st)
    locs = re.findall(r'<loc>(.*?)</loc>', data)
    state['patterns'].setdefault('jobmensa.de', {})['sitemapUrls'] = len(locs)
    locs.sort(key=lambda u: 0 if 'berlin' in u.lower() else 1)
    log('jobmensa: %d sitemap jobs' % len(locs))
    return scrape_ld_sitemap_filtered(locs, 'jobmensa.de', 'DE', max_fetches, deadline, city)

# ---------- key-based APIs (optional, from keys.json — never committed) ----------
# Adzuna HARD BUDGET (Andreas, 18 Dec 2026): 25 API calls TOTAL — overage costs money.
# 2026-12-19 (Andreas, dashboard plan details): test plan = 5 hits/min, 25 hits/DAY,
# 25 hits/MONTH, job search (UK). The MONTHLY 25 is the binding constraint (an hourly
# loop could burn 24/day), so the counter resets monthly, not daily or lifetime.
# Policy: 1 call per pass, soft cap 20/month (5 reserved for manual checks), query
# rotation across segments (API clamps results_per_page at 50 — verified), counter
# bumped BEFORE the request so a crash can never overspend. Only Andreas may raise
# the cap (e.g. after activating a paid plan in the Adzuna dashboard).
# 2026-12-18: country rotation — each call hits the next country (de→at→fr→gb→us→…);
# queries rotate per language; DE uses the BA city rotation for `where`.
# 2026-12-19 (Andreas): (1) JobZone targets ALL of Europe incl. UK; (2) stay on the
# FREE tier until income is generated. The free plan only covers "Job search (UK)",
# so UK_ONLY restricts Adzuna to gb calls — every free call hits a working endpoint.
# Set ADZUNA_UK_ONLY = False again if/when a paid plan is activated.
ADZUNA_UK_ONLY = True
ADZUNA_SOFT_CAP = 20  # MONTHLY soft cap (test plan: 25/day AND 25/month; 5 kept for manual)
ADZUNA_DE_QUERIES = ['pflegerin pflege', 'handwerk', 'lager logistik', 'kueche gastronomie',
                   'it software entwicklung', 'vertrieb sales', 'buero verwaltung',
                   'elektro', 'erzieher education', 'friseur beauty']
ADZUNA_EN_QUERIES = ['nurse care', 'warehouse logistics', 'chef kitchen', 'IT software developer',
                   'sales', 'office administration', 'electrician', 'teacher education',
                   'driver delivery', 'customer service']
ADZUNA_FR_QUERIES = ['infirmier', 'logistique entrepot', 'cuisine chef', 'developpeur informatique',
                   'commercial vente', 'secretaire administration', 'electricien', 'enseignant',
                   'chauffeur livraison', 'service client']
ADZUNA_NL_QUERIES = ['verpleegkundige', 'magazijn logistiek', 'chef kitchen', 'software developer',
                   'sales commercieel', 'administratie kantoor', 'elektricien', 'docent onderwijs',
                   'koerier bezorger', 'customer service']
ADZUNA_IT_QUERIES = ['infermiere', 'magazziniere logistica', 'cuoco cucina', 'sviluppatore software',
                   'vendite commerciale', 'impiegato amministrativo', 'elettricista', 'insegnante',
                   'autista consegne', 'customer service']
ADZUNA_PL_QUERIES = ['pielęgniarka opieka', 'magazyn logistyka', 'kucharz kuchnia', 'programista it',
                   'sprzedaz handel', 'administracja biuro', 'elektryk', 'nauczyciel edukacja',
                   'kierowca dostawa', 'obsluga klienta']
# (country code, queries, currency symbol, langs) — rotation order matters
ADZUNA_COUNTRIES = [
    # 2026-12-18 (Andreas: "spread over Europe"): Europe-only rotation; us/ca/au dropped.
    ('de', ADZUNA_DE_QUERIES, '€', ['de']),
    ('at', ADZUNA_DE_QUERIES, '€', ['de']),
    ('fr', ADZUNA_FR_QUERIES, '€', ['fr']),
    ('gb', ADZUNA_EN_QUERIES, '£', ['en']),
    ('nl', ADZUNA_NL_QUERIES, '€', ['nl']),
    ('it', ADZUNA_IT_QUERIES, '€', ['it']),
    ('pl', ADZUNA_PL_QUERIES, 'PLN', ['pl']),
    ('lu', ADZUNA_FR_QUERIES, '€', ['fr', 'de']),
    ('be', ADZUNA_FR_QUERIES, '€', ['fr', 'nl']),
    ('ie', ADZUNA_EN_QUERIES, '€', ['en']),
    ('es', ADZUNA_FR_QUERIES, '€', ['es']),
    ('pt', ADZUNA_FR_QUERIES, '€', ['pt']),
]

def _adz_first(v):
    """Adzuna returns display_name as list or string depending on field — be robust."""
    if isinstance(v, list): return str(v[0]).strip() if v else ''
    return str(v or '').strip()

def scrape_adzuna(deadline=None):
    k = keys.get('adzuna') or {}
    if not k.get('id') or not k.get('key'): return [], 'keys-missing'
    a = state.setdefault('adzuna', {'used': 0, 'cap': ADZUNA_SOFT_CAP, 'calls': []})
    # 2026-12-19 (dashboard): monthly budget — test plan allows 25/day AND 25/month.
    month = datetime.date.today().strftime('%Y-%m')
    if a.get('month') != month:
        a['month'] = month; a['used'] = 0; a['calls'] = []
        log('adzuna: monthly budget reset (%s)' % month)
    if int(a.get('used', 0)) >= int(a.get('cap', ADZUNA_SOFT_CAP)):
        return [], 'monthly budget exhausted (%d/%d calls; Adzuna test plan = 25/day AND 25/month — Andreas must raise the cap or activate a paid plan)' % (a.get('used', 0), a.get('cap', ADZUNA_SOFT_CAP))
    # Daily throttle (2026-12-19): at 1 call/HOUR the 25/month quota dies in <1 day.
    # 1 call/24h stretches the monthly quota across the whole month (cap 20 leaves 5 for manual).
    # Set JZ_ADZUNA_GAP_HOURS=0 to disable (e.g. if a paid plan is activated).
    gap_h = float(os.environ.get('JZ_ADZUNA_GAP_HOURS', '23'))
    if gap_h > 0:
        for c in reversed(a.get('calls') or []):
            try:
                age_h = (datetime.datetime.now(datetime.timezone.utc) -
                         datetime.datetime.fromisoformat(c['at'])).total_seconds() / 3600
                if age_h < gap_h:
                    return [], 'adzuna throttled: last call %.1fh ago < %.0fh gap (keeps 25/month quota alive all month)' % (age_h, gap_h)
            except Exception:
                continue
    n = int(a.get('used', 0))
    countries = [c for c in ADZUNA_COUNTRIES if c[0] == 'gb'] if ADZUNA_UK_ONLY else ADZUNA_COUNTRIES  # free plan = UK only until income
    cc, queries, cur, langs = countries[n % len(countries)]
    what = queries[(n // len(countries)) % len(queries)]
    # bump counter BEFORE the request — never risk an overspend
    a['used'] = int(a.get('used', 0)) + 1
    a.setdefault('calls', []).append({'at': now_iso(), 'what': what, 'cc': cc})
    save_state()
    params = {'app_id': k['id'], 'app_key': k['key'], 'results_per_page': 50,
              'sort_by': 'date', 'max_days_old': 30, 'what': what}
    if cc == 'de':
        params['where'] = _rotate('adz_de', BA_CITIES)
    url = 'https://api.adzuna.com/v1/api/jobs/' + cc + '/search/1?' + urllib.parse.urlencode(params)
    data, st = http_get(url)
    if not data: return [], 'fetch failed: ' + str(st)
    try: j = json.loads(data)
    except Exception: return [], 'bad json'
    jobs = []
    for r in (j.get('results') or []):
        loc = collapse(_adz_first((r.get('location') or {}).get('display_name') if isinstance(r.get('location'), dict) else r.get('location')))
        comp = r.get('company') or {}
        company = _adz_first(comp.get('display_name', '') if isinstance(comp, dict) else comp)
        desc = strip_html(str(r.get('description') or ''))
        sal = None
        try:
            lo, hi = float(r.get('salary_min') or 0), float(r.get('salary_max') or 0)
            if lo > 0 and hi > 0:
                sal = (lo, hi, cur + ('/y' if str(r.get('salary_interval') or '').lower().startswith('year') else '/mo'))
        except Exception: pass
        jobs.append(make_job(r.get('title'), company, loc, desc, r.get('redirect_url'), 'adzuna', cc.upper(),  # uppercase ISO — feed convention (review P1-13)
                             posted_iso=r.get('created'), sal=sal,
                             rtype=map_type_text(desc[:400]),
                             remote='remote' if re.search(r'\b(remote|home office)', desc[:600], re.I) else 'onsite',
                             cat_text=str(r.get('title') or '') + ' ' + desc[:300], langs=langs))
    return [x for x in jobs if x], 'ok (%d calls used, %s: %s)' % (a['used'], cc, what)

# ---------- Jooble API (key-based, regional country domains) ----------
# Andreas 2026-12-19: key registered on the ES site. Live-verified same day:
#  - keys are per country domain: the es key works ONLY at https://es.jooble.org/api/<key>
#    (main jooble.org/api/<key> returns 403)
#  - it accepts any location, but index depth varies hugely: Madrid ~30k totalCount,
#    Berlin ~267, Dubai 0 → with this key rotate ES cities; deeper DE/FR/IT/… coverage
#    needs keys registered on those country domains (de.jooble.org, fr.jooble.org, …)
#  - budget: Andreas reports 100 calls/day; Jooble help center says 500 LIFETIME per key.
#    Enforce both conservatively (env-tunable): 24/day (= one per CI pass) + 450 lifetime.
#  - ResultOnPage=100 verified → ~100 jobs per single call.
JOOBLE_MAX_PER_DAY = int(os.environ.get('JOOBLE_MAX_PER_DAY', '24'))
JOOBLE_MAX_LIFETIME = int(os.environ.get('JOOBLE_MAX_LIFETIME', '450'))
# ES cities by population — one per pass via _rotate
ES_CITIES = ['Madrid', 'Barcelona', 'Valencia', 'Sevilla', 'Zaragoza', 'Málaga',
             'Murcia', 'Palma', 'Las Palmas de Gran Canaria', 'Bilbao', 'Alicante', 'Córdoba']

def scrape_jooble(deadline=None):
    k = keys.get('jooble') or {}
    if not k.get('key'): return [], 'keys-missing'
    site = str(k.get('site') or 'es')
    base = ('https://%s.jooble.org/api/' % site) if site else 'https://jooble.org/api/'
    # Budget guard: daily + lifetime counters in state.json['jooble']
    ju = state.setdefault('jooble', {'day': None, 'calls_today': 0, 'lifetime': 0})
    today = now_iso()[:10]
    if ju.get('day') != today:
        ju['day'] = today; ju['calls_today'] = 0
    if ju['calls_today'] >= JOOBLE_MAX_PER_DAY or ju['lifetime'] >= JOOBLE_MAX_LIFETIME:
        return [], 'budget-exhausted (day %d/%d, lifetime %d/%d)' % (
            ju['calls_today'], JOOBLE_MAX_PER_DAY, ju['lifetime'], JOOBLE_MAX_LIFETIME)
    city = _rotate('jooble_city', ES_CITIES)
    data, st = http_post(base + str(k['key']),
                         json.dumps({'keywords': '', 'location': city, 'page': 1,
                                     'ResultOnPage': 100}).encode())
    ju['calls_today'] += 1; ju['lifetime'] += 1; save_state()
    if not data: return [], 'fetch failed: ' + str(st)
    try: j = json.loads(data)
    except Exception: return [], 'bad json'
    jobs = []
    for r in (j.get('jobs') or []):
        loc = collapse(str(r.get('location') or ''))
        desc = strip_html(str(r.get('snippet') or r.get('description') or ''))
        if len(desc) < 60:
            desc = (desc + ' Consulta la oferta completa en el enlace de la fuente. Jooble.').strip()
        jobs.append(make_job(r.get('title') or r.get('position'), r.get('company') or r.get('employer'),
                             loc, desc, r.get('link') or r.get('url'), 'jooble', 'ES',
                             posted_iso=r.get('updated'),
                             sal=parse_salary_text(str(r.get('salary') or '')),
                             rtype=map_type_text(desc[:400]),
                             remote='remote' if re.search(r'\b(remote|teletrabajo|home office)', desc[:600], re.I) else 'onsite',
                             cat_text=str(r.get('title') or '') + ' ' + desc[:300], langs=['es']))
    return [x for x in jobs if x], 'ok: %s (ES), call %d lifetime' % (city, ju['lifetime'])

# ---------- merge into data/scraped.json ----------
def merge_feed(new_jobs, dry=False):
    feed = load_json(FEED_PATH, {'meta': {'schema': 'jobzone-jobs-v1'}, 'jobs': []})
    by_id = {}
    for j in feed.get('jobs', []):
        if isinstance(j, dict) and j.get('id'): by_id[j['id']] = j
    added, updated, per_src = 0, 0, {}
    for j in new_jobs:
        if not j: continue
        old = by_id.get(j['id'])
        if old:
            for k in ('title', 'company', 'salMin', 'salMax', 'salNeg', 'unit',
                      'posted', 'desc', 'url', 'type', 'remote', 'cat'):
                if k in j: old[k] = j[k]
            # scrapedAt = first seen (never re-stamped); lastSeen = still listed on source
            old['lastSeen'] = j.get('scrapedAt') or old.get('scrapedAt') or old.get('lastSeen')
            updated += 1
        else:
            by_id[j['id']] = j; added += 1
            per_src[j['source']] = per_src.get(j['source'], 0) + 1
    cutoff = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=KEEP_DAYS)).isoformat()
    seen_of = lambda j: j.get('lastSeen') or j.get('scrapedAt') or '9999'
    jobs = [j for j in by_id.values() if seen_of(j) >= cutoff]
    jobs.sort(key=seen_of, reverse=True)
    if len(jobs) > MAX_FEED:
        # Capacity reached (2026-12-19 Andreas: "adding to most popular places first"):
        # evict oldest first; within ~12h age bands, jobs from less popular cities
        # (fewer live listings) go before popular ones.
        city_n = {}
        for j in jobs:
            c = (j.get('city') or '?').strip().lower()
            city_n[c] = city_n.get(c, 0) + 1
        base = datetime.datetime.now(datetime.timezone.utc).timestamp()
        def _evict_rank(j):
            try:
                age_h = (base - datetime.datetime.fromisoformat(seen_of(j))).timestamp() / 3600.0
            except Exception:
                age_h = 1e9
            return (-int(age_h // 12), city_n.get((j.get('city') or '?').strip().lower(), 0))
        jobs.sort(key=_evict_rank)
        jobs = jobs[-MAX_FEED:]  # keep newest + most popular
    if not dry:
        meta = feed.get('meta') or {}
        meta.update({'schema': 'jobzone-jobs-v1', 'version': int(meta.get('version') or 0) + 1,
                     'updated': now_iso(), 'count': len(jobs), 'added': added,
                     'note': 'Scraped job listings for JobZone, written by scraper/agent.py (the data agent). The app merges this on load; data/jobs.json (generated seed catalog) stays untouched. Git history = full audit trail.',
                     'sources': sorted({j.get('source', '') for j in jobs if j.get('source')})})
        tmp = FEED_PATH + '.tmp'
        with open(tmp, 'w') as f: json.dump({'meta': meta, 'jobs': jobs}, f, ensure_ascii=False)
        os.replace(tmp, FEED_PATH)
    return added, updated, len(jobs), per_src

# ---------- registry validation ----------
def find_sitemap(home_url, sitemaps_from_robots):
    for sm in sitemaps_from_robots:
        if sm.startswith('http'): return sm
    sp = urllib.parse.urlsplit(home_url)
    cand = sp.scheme + '://' + sp.netloc + '/sitemap.xml'
    data, _st = http_get(cand, timeout=20)
    if data and ('<loc>' in data or '<sitemap' in data): return cand
    return None

def validate_source(cc, s):
    st = sstate(cc, s['name'])
    if st.get('backoffUntil') and time.time() < st['backoffUntil']: return 'backoff'
    url = s['url']
    can, _delay, sitemaps = robots_info(url)
    if not can:
        s['status'] = 'blocked'; st['failStreak'] += 1; st['lastError'] = 'robots.txt disallow'
        apply_backoff(st); return 'blocked'
    data, status = http_get(url)
    st['lastRun'] = now_iso(); st['passes'] += 1
    if data is None:
        err = str(status)
        s['status'] = 'dead'; s['http'] = None
        st['failStreak'] += 1; st['lastError'] = err[:120]
        apply_backoff(st); return 'dead'
    prev_delivered = st.get('jobsNew', 0) > 0
    s['status'] = 'ok'; s['http'] = 200; s['lastChecked'] = today()
    st['failStreak'] = 0; st['lastError'] = None
    if s.get('priority') == 1 and not s.get('sitemap'):
        sm = find_sitemap(url, sitemaps)
        if sm: s['sitemap'] = sm
    s['jsonld'] = bool('ld+json' in data)
    return 'ok' + ('|regression?' if prev_delivered and not data else '')

def iter_sources(pilot_only=True):
    for cc, c in reg.get('countries', {}).items():
        if pilot_only and cc != 'DE': continue
        for s in c.get('sources', []):
            yield cc, s

def find_source(name):
    for cc, s in iter_sources(pilot_only=False):
        if s['name'] == name: return cc, s
    return None, None

# ---------- quota progress + report ----------
def update_progress():
    feed = load_json(FEED_PATH, {'jobs': []})
    src_cc = {s['name']: cc for cc, s in iter_sources(pilot_only=False)}
    per_cc = {}
    for j in feed.get('jobs', []):
        cc = j.get('country') or src_cc.get(j.get('source'), '?')
        per_cc[cc] = per_cc.get(cc, 0) + 1
    for cc, c in reg.get('countries', {}).items():
        c['progress'] = per_cc.get(cc, 0)
        c['lastChecked'] = today()
    return per_cc

def write_report(stats, warnings, next_steps, feed_total, per_cc):
    if not os.path.exists(REPORT_PATH):
        with open(REPORT_PATH, 'w') as f:
            f.write('# JobZone scraper report\n\nAgent runs, appended pass by pass.\n'
                    'Sources: `sources.json` · State: `state.json` · Feed: `../data/scraped.json`\n')
    lines = ['\n## Pass %d — %s\n' % (state['runs'], now_iso())]
    lines.append('| step | detail | result |')
    lines.append('|---|---|---|')
    for row in stats:
        lines.append('| ' + ' | '.join(str(x) for x in row) + ' |')
    lines.append('\n**Feed:** %d jobs live · by country: %s' % (feed_total, json.dumps(per_cc, ensure_ascii=False)))
    if warnings:
        lines.append('\n**Warnings:**')
        lines += ['- ' + w for w in warnings]
    lines.append('\n**Next steps:**')
    lines += ['- ' + n for n in next_steps]
    with open(REPORT_PATH, 'a') as f: f.write('\n'.join(lines) + '\n')

def git_push():
    """Push to origin/main using the fine-grained PAT stored in .git/gh_credentials (perms 600,
    configured via credential.helper). Non-fatal: on failure commits stay local and the next
    pass pushes them. Credentials never appear in logs or URLs."""
    try:
        env = dict(os.environ, GIT_TERMINAL_PROMPT='0')
        # stay in sync first: if a pass pushed while we worked, rebase ours on top
        subprocess.run(['git', 'pull', '--rebase', 'origin', 'main'], cwd=ROOT,
                       capture_output=True, text=True, timeout=120, env=env)
        r = subprocess.run(['git', 'push', 'origin', 'main'], cwd=ROOT, capture_output=True,
                           text=True, timeout=120, env=env)
        if r.returncode == 0:
            log('git: pushed to origin/main')
        else:
            err = (r.stderr or r.stdout).strip()
            log('git push failed: ' + err[:200])
    except Exception as e:
        log('git push failed: ' + str(e)[:160])

# ---------- verification gate ----------
# Andreas 2026-12-18: "do a commit / push after a verification every run."
# A pass may only commit/push when the merged feed passes these sanity checks;
# failures are logged as warnings and the commit is skipped (state stays local,
# next pass retries the push once the feed is clean again).
REQUIRED_JOB_FIELDS = ('id', 'title', 'company', 'city', 'url', 'source', 'country')

def verify_feed(expected_total=None):
    """Sanity-check data/scraped.json before commit. Returns (ok, problems)."""
    problems = []
    try:
        d = load_json(FEED_PATH, None)
    except Exception as e:
        return False, ['feed unreadable: %r' % (e,)]
    if not isinstance(d, dict) or not isinstance(d.get('jobs'), list):
        return False, ['feed missing jobs array']
    jobs = d['jobs']
    total = len(jobs)
    if total == 0:
        problems.append('empty feed')
    if total > MAX_FEED:
        problems.append('feed %d > MAX_FEED %d' % (total, MAX_FEED))
    ids = set()
    now = datetime.datetime.now(datetime.timezone.utc)
    for j in jobs:
        missing = [f for f in REQUIRED_JOB_FIELDS if not str(j.get(f) or '').strip()]
        if missing:
            problems.append('job %s missing %s' % (str(j.get('id'))[:12], ','.join(missing)))
        if len(str(j.get('desc') or '')) < 60:
            problems.append('job %s short desc' % str(j.get('id'))[:12])
        jid = j.get('id')
        if jid in ids:
            problems.append('dup id %s' % str(jid)[:12])
        ids.add(jid)
        try:
            dt = datetime.datetime.fromisoformat(str(j.get('posted') or '').replace('Z', '+00:00'))
            if dt > now + datetime.timedelta(days=1):
                problems.append('future posted %s' % str(jid)[:12])
            if dt < now - datetime.timedelta(days=MAX_AGE_DAYS + 5):
                problems.append('stale posted %s' % str(jid)[:12])
        except Exception:
            pass
        if len(problems) >= 25:
            problems.append('...truncated')
            break
    meta = d.get('meta') or {}
    if meta.get('count') not in (None, total):
        problems.append('meta.count %s != jobs %d' % (meta.get('count'), total))
    if expected_total is not None and total != expected_total:
        problems.append('total %d != merged %d' % (total, expected_total))
    return (not problems), problems[:8]

def git_commit(msg, files):
    try:
        subprocess.run(['git', 'add'] + files, cwd=ROOT, check=True, capture_output=True)
        r = subprocess.run(['git', 'commit', '-m', msg], cwd=ROOT, capture_output=True, text=True)
        if r.returncode == 0:
            log('git: committed — ' + msg)
            git_push()
            return True
        log('git: ' + (r.stdout or r.stderr).strip()[:160])
    except Exception as e:
        log('git failed: ' + str(e)[:160])
    return False

# ---------- one pass ----------
# ---------- Cloudflare D1 mirror (additive; scraped.json stays the site feed) ----------
D1_VERIFY_PER_PASS = int(os.environ.get('JOBZONE_D1_VERIFY', '40'))  # URLs per pass; 0 disables

def d1_upsert_jobs(jobs):
    """Write-through: upsert newly seen/updated jobs into the D1 mirror. Raises on failure."""
    from d1 import D1, load_creds
    from import_to_d1 import map_job, chunked, build_upsert, adopt_ids
    t, acct, db_id = load_creds()
    db = D1(t, acct, db_id)
    rows = [map_job(j, now_iso()) for j in jobs if j and j.get('id')]
    # adopt existing ids for (source, url) matches + dedupe within batch:
    # without this the unique index on (source, url) rejects whole chunks
    # whenever the id scheme drifted between passes (fixes 2026-12-19 pass 34)
    rows, _coll = adopt_ids(db, rows)
    for ch in chunked(rows):
        sql, params = build_upsert(ch)
        db.run(sql, params)
        time.sleep(0.05)
    return len(rows)

def d1_reconcile(feed_jobs):
    """P1-16: detect and heal mirror drift. Write-through only adds each pass's new
    jobs and swallows failures, so one failed pass left a permanent, invisible gap.
    Compares feed IDs against D1 IDs (paged SELECT), re-upserts everything missing
    (dead URLs are cleaned by d1_verify on a later pass), and reports stale rows
    (in mirror, no longer in feed) WITHOUT deleting them. Returns drift numbers."""
    from d1 import D1, load_creds
    t, acct, db_id = load_creds()
    db = D1(t, acct, db_id)
    # gap detection keys on the BUSINESS key (source, url), not the surrogate id.
    # Ids are now stable (sha1 of source|ad-url since 2026-12-19), but the business
    # key remains the robust choice: it also absorbs rows created before the
    # scheme change until the one-time migrate_ids.py runs.
    mirror = {}
    off = 0
    while True:
        rows = db.run('SELECT id, source, url FROM jobs LIMIT 5000 OFFSET ?', [off])
        for r in rows:
            if r.get('id'):
                mirror[(r.get('source'), r.get('url'))] = r['id']
        if len(rows) < 5000:
            break
        off += 5000
    feed_keys = {}
    for j in feed_jobs:
        if isinstance(j, dict) and j.get('id'):
            feed_keys[(j.get('source'), j.get('url'))] = j
    missing = set(feed_keys) - set(mirror)
    stale = set(mirror) - set(feed_keys)
    if missing:
        d1_upsert_jobs([feed_keys[k] for k in sorted(missing, key=str)])
    return {'feed': len(feed_keys), 'mirror_before': len(mirror),
            'missing': len(missing), 'stale': len(stale)}

def d1_verify_pass():
    import d1verify
    return d1verify.run_pass(d1verify.connect(), limit=D1_VERIFY_PER_PASS)


def scrape_finnno(deadline=None, max_fetches=None):
    """finn.no Atom feed (2,000 entries per request) -> ad URLs -> JobPosting JSON-LD.
    The feed carries only title/link/date; each ad page (finn.no/<id>) embeds a full
    schema.org JobPosting: title, organization, location, salary, employmentType,
    validThrough, datePosted. Skips ad URLs already in our feed, budgeted by
    max_fetches + deadline, 1s between ad fetches (no crawl-delay in finn robots).
    Verified live 2026-12-19."""
    if max_fetches is None:
        try: max_fetches = int(os.environ.get('JZ_FINN_MAX', '100'))
        except Exception: max_fetches = 100
    feed_url = 'https://www.finn.no/feed/job/atom.xml?rows=2000'
    if not robots_ok(feed_url):
        return [], 'robots-blocked'
    data, st = http_get(feed_url)
    if not data:
        return [], 'feed failed: ' + str(st)
    txt = data if isinstance(data, str) else data.decode('utf-8', 'replace')
    entries = re.findall(r'<entry>(.*?)</entry>', txt, re.S)
    have = set()  # ad URLs already in the feed -> no re-fetch
    try:
        for j in load_json(FEED_PATH, {}).get('jobs', []):
            if isinstance(j, dict) and j.get('url'): have.add(j['url'])
    except Exception:
        pass
    jobs, fetched, skipped = [], 0, 0
    for e in entries:
        if fetched >= max_fetches: break
        if deadline and time.time() > deadline: break
        m = re.search(r'<link[^>]*href="([^"]+)"', e)
        if not m: continue
        u = m.group(1).strip()
        if not u or u in have:
            skipped += 1; continue
        data, st = http_get(u)
        if not data:
            continue
        fetched += 1
        time.sleep(1.0)
        for ld in ld_jobposts(data):
            j = ld_to_job(ld, u, 'finn.no', 'NO')
            if j:
                jobs.append(j); break
    return jobs, 'ok: %d ads fetched, %d known skipped, %d entries in feed' % (fetched, skipped, len(entries))

def scrape_karriereat(deadline=None, max_fetches=60):
    """karriere.at (AT): flat jobs sitemap (newest-first, ~12.7k URLs) -> JobPosting JSON-LD.
    State remembers the newest job id seen (lastId), so repeat passes only fetch genuinely new jobs.
    Verified 2026-12-19: sitemap 1.5 MB / 12694 URLs; detail pages carry full JobPosting ld+json
    (title, hiringOrganization, jobLocation.address.addressLocality, employmentType, datePosted)."""
    SM = 'https://www.karriere.at/static/sitemaps/sitemap-jobs-https.xml'
    if not robots_ok(SM): return [], 'robots-blocked'
    data, st = http_get(SM)
    if not data: return [], 'sitemap failed: ' + str(st)
    ids = sorted((int(m) for m in re.findall(r'/jobs/(\d+)</loc>', data)), reverse=True)
    st_k = sstate('AT', 'karriere.at')
    last_id = int(st_k.get('lastId') or 0)
    fresh = [i for i in ids if i > last_id][:max_fetches]
    jobs = []
    errs, first_err = 0, None
    diag = None  # page diagnostics for the first fetched page that yielded no job
    for jid in fresh:
        if deadline and time.time() > deadline: break
        u = 'https://www.karriere.at/jobs/%d' % jid
        d, s2 = http_get(u)
        if not d:
            errs += 1
            if first_err is None: first_err = str(s2)[:90]
            continue
        time.sleep(1.0)
        got = 0
        for ld in ld_jobposts(d):
            j = ld_to_job(ld, u, 'karriere.at', 'AT')
            if j: jobs.append(j); got = 1; break
        if not got and diag is None:
            tm = re.search(r'<title[^>]*>(.{0,80}?)</title>', d, re.S | re.I)
            diag = 'page %dB, ld+json=%s, title=%r' % (
                len(d), 'application/ld+json' in d, (tm.group(1).strip()[:60] if tm else '?'))
    # cursor only advances when every id in this batch was actually fetched —
    # otherwise a blocked/failed batch would skip those jobs forever (2026-12-19 bug)
    if errs == 0 and ids and ids[0] > last_id:
        st_k['lastId'] = ids[0]
        save_state()
    msg = 'ok: %d new ids of %d in sitemap' % (len(fresh), len(ids))
    if errs: msg += '; %d fetch errors (first: %s)' % (errs, first_err)
    if diag: msg += '; no-job page diag: ' + diag
    return jobs, msg

# ---------- CleanJobData (normalized ATS feed, Bearer API) ----------
CJD_TYPES = {'FULL_TIME': 'Full-time', 'PART_TIME': 'Part-time', 'CONTRACT': 'Contract',
             'INTERN': 'Internship', 'TEMPORARY': 'Temp', 'FREELANCE': 'Freelance',
             'APPRENTICESHIP': 'Apprenticeship', 'VOLUNTEER': 'Volunteer',
             'PER_DIEM': 'Per diem', 'OTHER': 'Other'}
CJD_CC = {'DE': 'DE', 'AT': 'AT', 'NO': 'NO'}  # slice jobzone cares about

def _cjd_job(r):
    """Map one CleanJobData job object -> make_job, or None if unmappable."""
    cc = city = None
    locs = r.get('locations') or []
    prim = next((l for l in locs if l.get('is_primary')), locs[0] if locs else None)
    if prim:
        cc = CJD_CC.get(str(prim.get('country_code') or '').upper())
        city = collapse(prim.get('city_name') or prim.get('display_label') or '')
    if not cc or not city:
        loc = str(r.get('location') or '')
        m = re.search(r'\b(DE|AT|NO)\b\s*$', loc)
        if m:
            cc = m.group(1); city = collapse(loc.split(',')[0])
    if not cc or not city: return None
    comp = r.get('company') or {}
    company = collapse(str(comp.get('name') or '')) or str(r.get('employer_id') or '')
    desc = strip_html(str(r.get('description') or ''))
    sal = None
    try:
        lo, hi = r.get('salary_min'), r.get('salary_max')
        if lo and hi:
            sal = (float(lo), float(hi), str(r.get('salary_currency') or 'EUR').lower() + '/y')
    except Exception: pass
    lang = str(r.get('language') or '').lower()
    return make_job(r.get('title'), company, city, desc, r.get('application_url'),
                    'cleanjobdata', cc, posted_iso=r.get('published'), sal=sal,
                    rtype=CJD_TYPES.get(str(r.get('employment_type') or '').upper(), 'Full-time'),
                    remote='remote' if r.get('remote_type') == 'fully_remote' else 'onsite',
                    cat_text=str(r.get('title') or '') + ' ' + desc[:300],
                    langs=[lang] if lang in ('de', 'en', 'no', 'fr') else [])

def scrape_cleanjobdata(deadline=None, max_pages=5):
    """CleanJobData (DE/AT/NO): GET api.cleanjobdata.com/jobs, Bearer auth, cursor pagination.
    Trial plan: 300 req/day, 20 jobs/response, 14 days free; application_url is a
    cleanjobdata.com/apply/{id} redirect until a paid plan. Sync window = created_max_age
    (indexing time) since last successful sync +2h overlap; first run backfills 7d.
    Counter bumped BEFORE each request — never risk quota overspend."""
    k = keys.get('cleanjobdata') or {}
    key = k.get('key')
    if not key: return [], 'keys-missing'
    q = state.setdefault('cleanjobdata', {'day': today(), 'used': 0, 'cap': 280, 'lastSync': None})
    if q.get('day') != today():
        q['day'] = today(); q['used'] = 0
        log('cleanjobdata: daily quota reset (%s)' % today())
    if int(q.get('used', 0)) >= int(q.get('cap', 280)):
        return [], 'daily quota exhausted (%d/%d; CleanJobData trial = 300 req/day)' % (q.get('used'), q.get('cap'))
    if q.get('lastSync'):
        try:
            age_h = (datetime.datetime.now(datetime.timezone.utc) -
                     datetime.datetime.fromisoformat(q['lastSync'])).total_seconds() / 3600
            window_h = min(max(age_h + 2, 3), 168)
        except Exception:
            window_h = 24
    else:
        window_h = 168  # first run: backfill last 7d (trial only lasts 14 days)
    params = {'location': 'DE,AT,NO', 'created_max_age': '%dh' % int(window_h),
              'sort_by': 'published', 'limit': 20, 'extra_fields': 'description'}
    hdrs = {'Authorization': 'Bearer ' + key}
    jobs, pages, cursor, first_err = [], 0, None, None
    while pages < max_pages:
        if deadline and time.time() > deadline: break
        p = dict(params)
        if cursor: p['cursor'] = cursor
        q['used'] = int(q.get('used', 0)) + 1  # bump before the request
        save_state()
        data, st = http_get('https://api.cleanjobdata.com/jobs?' + urllib.parse.urlencode(p), headers=hdrs)
        pages += 1
        if not data:
            first_err = first_err or str(st)[:90]
            break
        try: j = json.loads(data)
        except Exception:
            first_err = first_err or 'bad json'
            break
        if j.get('errors') or j.get('error'):
            first_err = first_err or str(j.get('errors') or j.get('error'))[:90]
            break
        for r in (j.get('data') or []):
            jb = _cjd_job(r)
            if jb: jobs.append(jb)
        cursor = (j.get('pagination') or {}).get('next_page')
        if not cursor: break
        if deadline and time.time() + 5 > deadline: break
        time.sleep(1.0)
    q['lastSync'] = now_iso()
    save_state()
    msg = 'ok (%d calls today, window %dh, %d pages)' % (q['used'], int(window_h), pages)
    if first_err: msg += '; first error: ' + first_err
    return jobs, msg

def do_pass(args):
    state['runs'] += 1
    save_state()
    t0 = time.time()
    stats, warnings, all_new = [], [], []
    smoke = args.smoke

    # 1) validate registry (DE first in pilot mode)
    n_val = 0
    for cc, s in iter_sources(pilot_only=not args.all_countries):
        if s.get('api'): continue  # API sources have no page to validate
        if args.limit_hosts and n_val >= args.limit_hosts: break
        if s.get('status') == 'dead' and not args.recheck_dead: continue
        r = validate_source(cc, s)
        n_val += 1
        if r.startswith('ok') and 'regression' in r: warnings.append('Source ' + s['name'] + ': regression? previously delivered, check parser.')
        stats.append(['validate', s['name'] + ' (' + cc + ')', r])

    # 2) scrape rotating city (BA_CITIES) + rotating country (adzuna) — budgeted by deadline
    budget = 90 if smoke else 1500
    dl = t0 + budget
    def enabled(name):
        cc, s = find_source(name)
        return s is not None and s.get('status') not in ('blocked', 'dead')

    if not args.skip_ba and enabled('arbeitsagentur.de'):
        ba_city = _rotate('ba', BA_CITIES)
        js, r, pages = scrape_ba(city=ba_city, max_pages=(2 if smoke else 12), deadline=dl)
        st = sstate('DE', 'arbeitsagentur.de'); st['lastRun'] = now_iso(); st['jobsTotal'] += len(js)
        all_new += js
        stats.append(['scrape BA', '%s, %d pages, %d kept' % (ba_city, pages, len(js)), r])
        if not js and st.get('jobsNew', 0) > 0: warnings.append('BA regression: 0 jobs this pass.')

    if not args.skip_jobsde and enabled('jobs.de'):
        js, r = scrape_jobsde(max_fetches=(8 if smoke else 60), deadline=dl)
        st = sstate('DE', 'jobs.de'); st['lastRun'] = now_iso(); st['jobsTotal'] += len(js)
        all_new += js
        stats.append(['scrape jobs.de', '%d kept' % len(js), r])

    if not args.skip_jobmensa and enabled('jobmensa.de'):
        js, r = scrape_jobmensa(max_fetches=(8 if smoke else 60), deadline=dl)
        st = sstate('DE', 'jobmensa.de'); st['lastRun'] = now_iso(); st['jobsTotal'] += len(js)
        all_new += js
        stats.append(['scrape jobmensa.de', '%d kept' % len(js), r])

    if enabled('adzuna'):
        js, r = scrape_adzuna(deadline=dl)
        st = sstate('DE', 'adzuna'); st['lastRun'] = now_iso(); st['jobsTotal'] += len(js)
        all_new += js
        stats.append(['scrape adzuna', '%d kept' % len(js), r])
        if r == 'keys-missing': warnings.append('Adzuna key missing → scraper/keys.json')

    # jooble's website source is robots-blocked (status 'dead' in the registry), but the
    # key-based API (jooble.org/api/<key>) is the sanctioned way to use Jooble — run it
    # whenever a key exists, regardless of the website source status. (Andreas 2026-12-19:
    # "i have the jooble key" — Europe/Dubai rotation plan.)
    if enabled('jooble') or (keys.get('jooble') or {}).get('key'):
        js, r = scrape_jooble(deadline=dl)
        # jobs are tagged ES (es-key rotates Spanish cities) → record source state under ES
        st = sstate('ES', 'jooble'); st['lastRun'] = now_iso(); st['jobsTotal'] += len(js)
        all_new += js
        stats.append(['scrape jooble', '%d kept' % len(js), r])
        if r == 'keys-missing': warnings.append('Jooble key missing → scraper/keys.json')
        if r.startswith('budget'): warnings.append('Jooble budget: ' + r)

    if enabled('finn.no'):
        js, r = scrape_finnno(deadline=dl, max_fetches=(8 if smoke else None))
        st = sstate('NO', 'finn.no'); st['lastRun'] = now_iso(); st['jobsTotal'] += len(js)
        all_new += js
        stats.append(['scrape finn.no', '%d kept' % len(js), r])

    if enabled('karriere.at'):
        js, r = scrape_karriereat(deadline=dl, max_fetches=(8 if smoke else 60))
        st = sstate('AT', 'karriere.at'); st['lastRun'] = now_iso(); st['jobsTotal'] += len(js)
        all_new += js
        stats.append(['scrape karriere.at', '%d kept' % len(js), r])

    if enabled('cleanjobdata'):
        js, r = scrape_cleanjobdata(deadline=dl, max_pages=(1 if smoke else 5))
        st = sstate('DE', 'cleanjobdata'); st['lastRun'] = now_iso(); st['jobsTotal'] += len(js)
        all_new += js
        stats.append(['scrape cleanjobdata', '%d kept' % len(js), r])
        if r == 'keys-missing': warnings.append('CleanJobData key missing → secret CLEANJOBDATA_API_KEY or scraper/keys.json')

    # 3) merge
    added, updated, feed_total, per_src = merge_feed(all_new, dry=args.dry)
    stats.append(['merge', '+%d new, %d updated' % (added, updated), '%d in feed' % feed_total])

    # D1 mirror: write-through + URL liveness verification (additive, never fatal)
    if not args.dry:
        try:
            n = d1_upsert_jobs(all_new)
            stats.append(['d1', 'upserted %d jobs' % n, 'mirror'])
        except Exception as e:
            warnings.append('D1 write-through failed: ' + str(e)[:140])
        # P1-16: heal any mirror gap left by failed/missed write-throughs and make
        # drift visible in REPORT.md instead of silent
        try:
            rec = d1_reconcile(load_json(FEED_PATH, {'jobs': []}).get('jobs', []))
            stats.append(['d1-reconcile',
                          '%d missing refilled (mirror %d, feed %d)' % (rec['missing'], rec['mirror_before'], rec['feed']),
                          '%d stale rows in mirror, left in place' % rec['stale']])
        except Exception as e:
            warnings.append('D1 reconcile failed: ' + str(e)[:140])
        if D1_VERIFY_PER_PASS > 0:
            try:
                vs = d1_verify_pass()
                stats.append(['verify',
                              '%d checked: %d ok / %d dead-hits / %d errors' % (vs['checked'], vs['ok'], vs['dead'], vs['error']),
                              '%d marked dead, %d deleted' % (vs['marked_dead'], vs['deleted'])])
            except Exception as e:
                warnings.append('D1 verify failed: ' + str(e)[:140])

    # 4) progress + self-improvement bookkeeping
    per_cc = update_progress()
    for src, n in per_src.items():
        cc, s = find_source(src)
        st = sstate(cc or '?', src)
        st['jobsNew'] = st.get('jobsNew', 0) + n
    de = reg['countries'].get('DE', {})
    quota = de.get('quota_target', 1500)
    next_steps = []
    if feed_total < quota:
        next_steps.append('DE feed %d/%d — run more passes (BA max pages 12; jobs.de/jobmensa 60 fetches each).'
                          % (per_cc.get('DE', 0), quota))
    if not (keys.get('adzuna') or {}).get('key'):
        next_steps.append('Adzuna key: register free at https://developer.adzuna.com → put id+key in scraper/keys.json (gitignored).')
    else:
        _a = state.get('adzuna') or {}
        next_steps.append('Adzuna budget: %d/%d calls used this MONTH (test plan: 5/min, 25/day, 25/month — overage is BILLABLE; Andreas raises the cap or activates a paid plan).' % (_a.get('used', 0), _a.get('cap', ADZUNA_SOFT_CAP)))
    if not (keys.get('jooble') or {}).get('key'):
        next_steps.append('Jooble key: register free at https://jooble.org/api → put key in scraper/keys.json (gitignored).')
    dead = [s['name'] for cc, s in iter_sources(pilot_only=False) if s.get('status') == 'dead']
    if dead: next_steps.append('Dead sources (verify manually, maybe fix URL): ' + ', '.join(dead))
    blocked = [s['name'] for cc, s in iter_sources(pilot_only=False) if s.get('status') == 'blocked']
    if blocked: next_steps.append('Blocked by robots (respect — find alternative official API/feeds): ' + ', '.join(blocked))
    if per_cc.get('DE', 0) >= quota:
        next_steps.append('DE quota reached — move pilot to next country (AT or NL) or tune filters.')

    # 5) regenerate + verify + report + commit. Report runs AFTER verify so REPORT.md
    #    carries generator/verify warnings (review P2-11); a failed verify exits 1 so
    #    CI skips the data commit (review P0-1 — corrupt/empty feed must never deploy).
    ok = True
    if not args.dry:
        save_state(); save_registry()
        files = ['scraper/sources.json', 'scraper/state.json', 'scraper/REPORT.md', 'data/scraped.json']
        # regenerate static pages from the fresh data so the site never goes stale
        try:
            r = subprocess.run(['node', os.path.join(ROOT, 'tools', 'generate_static.mjs')],
                               cwd=ROOT, capture_output=True, text=True, timeout=180)
            if r.returncode == 0:
                files += ['index.html', 'cities.html', 'sitemap.xml', 'llms-full.txt', 'data/jobs.json']
                for d in ('job', 'city', 'c'):
                    dp = os.path.join(ROOT, d)
                    if os.path.isdir(dp):
                        files += [d + '/' + f for f in os.listdir(dp)]
                stats.append(('static', 'generate_static.mjs', 'regenerated'))
            else:
                warnings.append('generator failed: ' + (r.stderr or '').strip()[:140])
        except Exception as e:
            warnings.append('generator error: %r' % (e,))
        ok, problems = verify_feed(feed_total)
        if not ok:
            warnings.append('VERIFY FAILED — commit/push skipped: ' + '; '.join(problems[:4]))
            log('VERIFY FAILED: ' + '; '.join(problems[:4]))
        write_report(stats, warnings, next_steps, feed_total, per_cc)
        if ok:
            git_commit('data: agent pass %d — +%d new jobs (feed %d/%d, verified)' % (state['runs'], added, feed_total, MAX_FEED), files)
            state['lastVerified'] = now_iso()
    log('pass %d done in %.0fs — feed %d jobs, +%d new' % (state['runs'], time.time() - t0, feed_total, added))
    for w in warnings: log('WARN: ' + w)
    if not ok:
        log('exit 1 — verify gate blocked this pass (no data commit)')
        sys.exit(1)

# ---------- entry ----------
def main():
    ap = argparse.ArgumentParser(description='JobZone data agent')
    ap.add_argument('--pass', dest='do_pass', action='store_true', help='run one pass')
    ap.add_argument('--loop', type=float, default=0, help='run forever, every N hours')
    ap.add_argument('--smoke', action='store_true', help='tiny limits (test)')
    ap.add_argument('--all-countries', action='store_true', help='validate all countries, not just DE')
    ap.add_argument('--limit-hosts', type=int, default=0)
    ap.add_argument('--recheck-dead', action='store_true')
    ap.add_argument('--no-git', action='store_true')
    ap.add_argument('--dry', action='store_true', help='no writes at all')
    ap.add_argument('--skip-ba', action='store_true'); ap.add_argument('--skip-jobsde', action='store_true')
    ap.add_argument('--skip-jobmensa', action='store_true')
    args = ap.parse_args()
    if args.no_git:
        globals()['git_commit'] = lambda msg, files: log('git skipped (--no-git)') or False
    if args.loop > 0:
        log('loop mode: pass every %sh — Ctrl+C to stop' % args.loop)
        while True:
            try: do_pass(args)
            except (Exception, SystemExit) as e:  # SystemExit = verify gate; keep loop alive
                log('PASS FAILED: ' + repr(e))
                import traceback; traceback.print_exc()
            time.sleep(max(60, args.loop * 3600))
    else:
        do_pass(args)

if __name__ == '__main__':
    main()
