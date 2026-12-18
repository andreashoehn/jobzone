#!/usr/bin/env python3
"""Generate scraper/sources.json — the European scraper source registry.

Country -> cities -> pages where jobs are offered/seeked.
Quotas are population-weighted toward the 15k dataset target
(10k-20k band; quotas stretch linearly with the target).
Population basis: EU+EEA+UK+CH+Western Balkans + UA + BY + TR + RU
(RU counted at ~106M European part). Verified/extended by agent.py.

Usage: python3 gen_registry.py   (writes sources.json next to it)
"""
import json, os

TARGET = 15000  # mid-point of 10k-20k band

# code: (name, pop_millions, [sources], [cities])
# source: (name, url, type, priority, note)
C = {
 'DE': ('Germany', 83.6, [
   ('jobs.de','https://www.jobs.de/','html+sitemap',1,'robots: Allow /, crawl-delay 10; /api/gmapi disallowed; sitemaps /sitemap.xml + /search/sitemap.xml'),
   ('interamt.de','https://www.interamt.de/','html',1,'BA-affiliated job board; robots mostly permissive; search endpoint to discover'),
   ('jobmensa.de','https://www.jobmensa.de/','html+sitemap',1,'robots Allow; sitemap sitemaps/jobsearch_jobs.xml.gz'),
   ('arbeitsagentur.de','https://www.arbeitsagentur.de/jobsuche/','html+api',1,'BA Jobsuche (SPA, no robots.txt fallback) — internal JSON API to probe'),
   ('stepstone.de','https://www.stepstone.de/','html',2,'robots check needed; big board, likely anti-bot'),
   ('indeed.de','https://de.indeed.de/','html',2,'usually anti-bot; verify'),
   ('jobscout24.de','https://www.jobscout24.de/','html',3,'verify domain'),
 ], ['Berlin','Hamburg','Munich','Cologne','Frankfurt','Stuttgart','Dusseldorf','Leipzig','Dresden','Nuremberg']),
 'FR': ('France', 68.4, [
   ('france-travail.fr','https://www.france-travail.fr/','html+public',1,'national public employment service'),
   ('hellowork.com','https://www.hellowork.com/','html',1,'former APEC, big French board'),
   ('welcome.eu','https://www.welcome.eu/','html',1,'jobs+international profiles'),
   ('indeed.fr','https://fr.indeed.com/','html',2,'anti-bot likely'),
   ('leboncoin','https://www.leboncoin.fr/','html',3,'classifieds — offres emploi section'),
 ], ['Paris','Lyon','Marseille','Toulouse','Nice','Nantes','Strasbourg','Montpellier','Bordeaux','Lille']),
 'GB': ('United Kingdom', 67.9, [
   ('reed.co.uk','https://www.reed.co.uk/','html',1,'big UK board'),
   ('totaljobs.com','https://www.totaljobs.com/','html',1,'big UK board'),
   ('cv-library.co.uk','https://www.cv-library.co.uk/','html',2,''),
   ('indeed.co.uk','https://uk.indeed.com/','html',2,'anti-bot likely'),
 ], ['London','Manchester','Birmingham','Leeds','Glasgow','Liverpool','Bristol','Sheffield','Edinburgh','Newcastle']),
 'IT': ('Italy', 58.9, [
   ('indeed.it','https://it.indeed.com/','html',1,'anti-bot likely'),
   ('infojobs.it','https://www.infojobs.it/','html',1,''),
   ('subito.it','https://www.subito.it/','html',2,'classifieds — Offerte di lavoro section'),
   ('cityrv','https://www.cityrv.com/','html',3,'verify'),
 ], ['Roma','Milano','Napoli','Torino','Palermo','Genova','Bologna','Firenze','Bari','Venezia']),
 'ES': ('Spain', 48.6, [
   ('indeed.es','https://es.indeed.com/','html',1,'anti-bot likely'),
   ('infojobs.es','https://www.infojobs.es/','html',2,'verify domain'),
   ('trabalhe','https://www.trabalhe.com/','html',3,'verify'),
 ], ['Madrid','Barcelona','Valencia','Sevilla','Zaragoza','Malaga','Murcia','Palma','Las Palmas','Bilbao']),
 'PL': ('Poland', 36.6, [
   ('pracuj.pl','https://www.pracuj.pl/','html',1,'major Polish board'),
   ('infopraca.pl','https://www.infopraca.pl/','html',1,''),
   ('thejoboffer.com','https://www.thejoboffer.com/','html',1,''),
   ('olx.pl','https://www.olx.pl/praca/','html',2,'classifieds job section'),
 ], ['Warszawa','Krakow','Lodz','Wroclaw','Poznan','Gdansk','Szczecin','Bydgoszcz','Lublin','Katowice']),
 'UA': ('Ukraine', 38.0, [
   ('rabota.ua','https://www.rabota.ua/','html',1,'major UA board'),
   ('work.ua','https://www.work.ua/','html',1,'major UA board'),
 ], ['Kyiv','Kharkiv','Odesa','Dnipro','Lviv','Zaporizhzhia']),
 'RO': ('Romania', 19.1, [
   ('hjob.ro','https://www.hjob.ro/','html',1,''),
   ('bestjobs.ro','https://www.bestjobs.ro/','html',1,''),
   ('ejobs.ro','https://www.ejobs.ro/','html',1,''),
 ], ['Bucuresti','Cluj-Napoca','Timisoara','Iasi','Constanta','Brasov','Craiova','Galati']),
 'NL': ('Netherlands', 18.0, [
   ('werk.nl','https://www.werk.nl/','html+public',1,'Dutch public employment service (UWV)'),
   ('indeed.nl','https://nl.indeed.com/','html',1,'anti-bot likely'),
   ('nationalevacaturebank.nl','https://www.nationalevacaturebank.nl/','html',2,'verify'),
 ], ['Amsterdam','Rotterdam','Den Haag','Utrecht','Eindhoven','Groningen','Tilburg','Almere','Breda','Nijmegen']),
 'BE': ('Belgium', 11.8, [
   ('talent.be','https://www.talent.be/','html+public',1,'VDAB Flemish public service'),
   ('indeed.be','https://be.indeed.com/','html',2,'verify domain / anti-bot'),
   ('actiris','https://www.actiris.be/','html',2,'Brussels public service — verify'),
 ], ['Brussel','Antwerpen','Gent','Charleroi','Luik','Brugge','Leuven','Mons']),
 'CZ': ('Czechia', 10.9, [
   ('prace.cz','https://www.prace.cz/','html',1,'verify domain'),
   ('platy.cz','https://www.platy.cz/','html',2,'verify — salary+jobs portal'),
 ], ['Praha','Brno','Ostrava','Plzen','Liberec','Olomouc']),
 'SE': ('Sweden', 10.6, [
   ('arbetsformedlingen.se','https://arbetsformedlingen.se/platsbanken/','html+public',1,'Platsbanken — public'),
   ('indeed.se','https://se.indeed.com/','html',2,'verify / anti-bot'),
 ], ['Stockholm','Goteborg','Malmo','Uppsala','Linkoping','Vasteras','Orebro','Lund']),
 'PT': ('Portugal', 10.4, [
   ('sapo.pt','https://emprego.sapo.pt/','html',1,'Sapo Emprego — verify URL'),
   ('indeed.pt','https://pt.indeed.com/','html',1,'anti-bot likely'),
   ('net-empregos.com','https://www.net-empregos.com/','html',1,''),
 ], ['Lisboa','Porto','Braga','Coimbra','Aveiro','Setubal','Evora','Funchal']),
 'GR': ('Greece', 10.4, [
   ('workonline.gr','https://www.workonline.gr/','html',1,'verify'),
   ('oaed.gr','https://www.oaed.gr/','html+public',2,'OAED public — verify job section'),
 ], ['Athina','Thessaloniki','Patras','Heraklion','Larissa','Volos','Ioannina','Chania']),
 'HU': ('Hungary', 9.6, [
   ('jobline.hu','https://jobline.hu/','html',1,''),
   ('profession.hu','https://profession.hu/','html',2,'verify'),
 ], ['Budapest','Debrecen','Szeged','Miskolc','Pecs','Gyor','Nyiregyhaza','Szekesfehervar']),
 'AT': ('Austria', 9.2, [
   ('karriere.at','https://www.karriere.at/','html',1,'major AT board'),
   ('jobs.at','https://www.jobs.at/','html',1,''),
   ('ams.at','https://www.ams.at/','html+public',1,'AMS — Austrian public employment service'),
 ], ['Wien','Graz','Linz','Salzburg','Innsbruck','Klagenfurt']),
 'BY': ('Belarus', 9.2, [
   ('rabota.by','https://rabota.by/','html',1,'major BY board'),
 ], ['Minsk','Gomel','Mogilev','Vitebsk','Grodno','Brest']),
 'CH': ('Switzerland', 8.9, [
   ('jobs.ch','https://www.jobs.ch/','html',1,'major CH board'),
   ('jobup.ch','https://www.jobup.ch/','html',1,''),
   ('raus','https://www.jobs.rm.ch/','html',3,'verify'),
 ], ['Zurich','Geneve','Basel','Lausanne','Bern','Winterthur','Luzern','St. Gallen']),
 'TR': ('Turkey', 85.0, [
   ('kariyer.net','https://www.kariyer.net/','html',1,'major TR board'),
   ('yenibiris.com','https://www.yenibiris.com/','html',1,'major TR board'),
   ('secretar','https://www.secretarcv.com/','html',3,'verify'),
 ], ['Istanbul','Ankara','Izmir','Bursa','Antalya','Adana','Konya','Gaziantep']),
 'RS': ('Serbia', 6.6, [
   ('startit.rs','https://www.startit.rs/','html',1,''),
   ('poslovi.infostud.com','https://poslovi.infostud.com/','html',1,''),
 ], ['Beograd','Novi Sad','Nis','Kragujevac','Subotica','Cacak']),
 'BG': ('Bulgaria', 6.4, [
   ('jobs.bg','https://jobs.bg/','html',1,'verify'),
   ('rabotata.bg','https://rabotata.bg/','html',3,'verify'),
 ], ['Sofia','Plovdiv','Varna','Burgas','Ruse']),
 'DK': ('Denmark', 5.9, [
   ('workindenmark.dk','https://www.workindenmark.dk/','html+public',1,'official Denmark portal'),
   ('jobnet.dk','https://jobnet.dk/','html',2,'verify'),
 ], ['Kobenhavn','Aarhus','Odense','Aalborg','Esbjerg']),
 'FI': ('Finland', 5.6, [
   ('duunitori.fi','https://www.duunitori.fi/','html',1,'verify'),
   ('te-palvelut.fi','https://te-palvelut.fi/','html+public',2,'new Finnish public service — verify'),
 ], ['Helsinki','Espoo','Tampere','Vantaa','Oulu','Turku']),
 'NO': ('Norway', 5.5, [
   ('nav.no','https://www.nav.no/','html+public',1,'NAV public — job section'),
   ('finn.no','https://www.finn.no/','html',1,'jobs section (jobb) — verify URL'),
 ], ['Oslo','Bergen','Trondheim','Stavanger','Kristiansand']),
 'IE': ('Ireland', 5.4, [
   ('jobs.ie','https://www.jobs.ie/','html+public',1,'Irish public service'),
   ('indeed.ie','https://ie.indeed.com/','html',2,'anti-bot likely'),
   ('jobsireland.ie','https://www.jobsireland.ie/','html',2,'EURES national — verify'),
 ], ['Dublin','Cork','Limerick','Galway','Waterford']),
 'SK': ('Slovakia', 5.4, [
   ('zamestnaj.sk','https://www.zamestnaj.sk/','html',1,'verify'),
   ('profesia.sk','https://www.proesia.sk/','html',3,'verify'),
 ], ['Bratislava','Kosice','Presov','Nitra']),
 'HR': ('Croatia', 3.9, [
   ('hzz.hr','https://www.hzz.hr/','html+public',1,'Croatian public employment service'),
   ('mojhr.hr','https://www.mojhr.hr/','html',2,'verify'),
 ], ['Zagreb','Split','Rijeka','Osijek','Zadar']),
 'BA': ('Bosnia-Herzegovina', 3.2, [
   ('zaposli.ba','https://www.zaposli.ba/','html',1,'verify'),
   ('poslovi.ba','https://www.poslovi.ba/','html',3,'verify'),
 ], ['Sarajevo','Banja Luka','Tuzla','Zenica']),
 'RU': ('Russia (European part)', 106.0, [
   ('hh.ru','https://hh.ru/','html+api',1,'HeadHunter — biggest RU board, has open API'),
   ('superjob.ru','https://www.superjob.ru/','html',1,''),
   ('trudvsem.ru','https://trudvsem.ru/','html+public',1,'RU public employment service — has open API'),
   ('zarplata.ru','https://www.zarplata.ru/','html',2,'verify'),
 ], ['Moskva','Sankt-Peterburg','Novosibirsk','Ekaterinburg','Kazan','Nizhny Novgorod','Chelyabinsk','Samara']),
 'LT': ('Lithuania', 2.9, [
   ('cvbankas.lt','https://www.cvbankas.lt/','html',1,'verify'),
   ('cvmarket.lt','https://www.cvmarket.lt/','html',2,'verify'),
 ], ['Vilnius','Kaunas','Klaipeda','Siauliai']),
 'SI': ('Slovenia', 2.1, [
   ('mojedelo.si','https://www.mojedelo.si/','html',1,'verify'),
   ('zavod.si','https://www.ess.si/','html+public',2,'public — verify'),
 ], ['Ljubljana','Maribor','Celje','Koper']),
 'LV': ('Latvia', 1.9, [
   ('cvonline.lv','https://www.cvonline.lv/','html',1,'verify'),
 ], ['Riga','Daugavpils','Liepaja']),
 'EE': ('Estonia', 1.4, [
   ('cvkeskus.ee','https://www.cvkeskus.ee/','html',1,'verify'),
 ], ['Tallinn','Tartu']),
 'LU': ('Luxembourg', 0.66, [
   ('adem.lu','https://www.adem.lu/','html+public',1,'ADEM public'),
 ], ['Luxembourg']),
}

def main():
    here = os.path.dirname(os.path.abspath(__file__))
    pops = {k: v[1] for k, v in C.items()}
    total = sum(pops.values())
    countries = {}
    acc = 0
    keys = sorted(C, key=lambda k: -pops[k])
    for i, k in enumerate(keys):
        name, pop, srcs, cities = C[k]
        quota = round(TARGET * pop / total)
        if i == len(keys) - 1:
            quota = TARGET - acc  # rounding residue to last (smallest)
        acc += quota
        countries[k] = {
            'name': name, 'pop_m': pop, 'quota_target': quota,
            'progress': 0,
            'sources': [{'name': n, 'url': u, 'type': t, 'priority': p,
                         'note': note, 'status': 'seed', 'lastChecked': None,
                         'http': None, 'sitemap': None, 'jsonld': False,
                         'failStreak': 0, 'backoffUntil': None}
                        for (n, u, t, p, note) in srcs],
            'cities': {c: {'portals': [], 'searchUrls': [], 'count': 0} for c in cities},
        }
    reg = {
        'meta': {
            'generated': '2026-12-18', 'target_total': TARGET,
            'band': [10000, 20000],
            'population_basis': 'EU+EEA+UK+CH+Balkans+UA+BY+TR+RU(European part ~106M); total %.0fM' % total,
            'distribution': 'population-weighted quotas; adjust by moving quota_target and re-running scrape passes',
            'mandatory_fields': ['id','url','title','company','city','cat','type','remote','desc','posted','source','scrapedAt'],
            'salary_rule': 'no salary given -> salNeg:true, UI shows Negotiable',
            'note': 'status seeded=unverified; agent.py verifies robots/HTTP/sitemap/JSON-LD and flips status to ok|blocked|dead',
        },
        'countries': countries,
    }
    out = os.path.join(here, 'sources.json')
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(reg, f, ensure_ascii=False, indent=1)
    print('wrote', out)
    print('countries:', len(countries), 'sources:', sum(len(v['sources']) for v in countries.values()))
    print('quota sum:', sum(v['quota_target'] for v in countries.values()))
    for k in keys[:8]:
        print(' ', k, C[k][0], C[k][1], '->', countries[k]['quota_target'])

if __name__ == '__main__':
    main()
