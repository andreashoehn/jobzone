"""One-time migration to stable job ids (2026-12-19).

Old scheme: id = sha1(source|title|company|city)  -- drifts when listing text is edited
New scheme: id = sha1(source|url)                 -- url is the original ad URL (immutable);
             jobs sharing one (source, url) get sha1(source|url|city) instead.

Does two things:
  1. re-keys data/scraped.json in place (same JSON style the agent writes)
  2. updates the D1 mirror: computes the new id per row from (source, url)
     and UPDATEs rows where it differs (idempotent - re-running is a no-op)

Usage:
  python3 migrate_ids.py --dry                       # preview, writes nothing
  python3 migrate_ids.py --apply                     # migrate feed + live D1
  python3 migrate_ids.py --apply --local FILE.sqlite # test against local SQLite

Run AFTER an agent pass finishes and its watcher committed (a running pass holds
the old code in memory). Afterwards regenerate pages:
  node ../tools/generate_static.mjs
"""
import hashlib, json, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
FEED = os.path.join(REPO, 'data', 'scraped.json')


def new_id(source, url, city=None):
    key = source + '|' + url + ('|' + (city or '') if city else '')
    return 'sc-' + hashlib.sha1(key.encode('utf-8')).hexdigest()[:16]


def rekey_feed(dry=True):
    with open(FEED, encoding='utf-8') as f:
        data = json.load(f)
    jobs = data.get('jobs', [])
    # which (source, url) are shared by >1 job -> those get the city suffix
    from collections import Counter
    c = Counter((j.get('source'), j.get('url')) for j in jobs)
    changed = dup_pairs = missing_url = 0
    seen = {}
    for j in jobs:
        src, url = j.get('source'), j.get('url')
        if not url:
            missing_url += 1
            continue
        shared = c[(src, url)] > 1
        if shared:
            dup_pairs += 1
        nid = new_id(src, url, j.get('city') if shared else None)
        if nid in seen:
            print('  WARN: id collision %s (kept first)' % nid)
            continue
        seen[nid] = j
        if nid != j.get('id'):
            changed += 1
            if not dry:
                j['id'] = nid
    if not dry and changed:
        tmp = FEED + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False)
        os.replace(tmp, FEED)
    print('feed: %d jobs, %d ids changed%s, %d in shared-url groups, %d url-less'
          % (len(jobs), changed, ' (dry)' if dry else '', dup_pairs, missing_url))
    return changed


def migrate_d1(store, dry=True):
    rows, off = [], 0
    while True:
        page = store.run('SELECT id, source, url FROM jobs LIMIT 5000 OFFSET ?', [off])
        rows.extend(page)
        if len(page) < 5000:
            break
        off += 5000
    diffs, skipped = [], 0
    for r in rows:
        src, url, oid = r.get('source'), r.get('url'), r.get('id')
        if not url:
            skipped += 1
            continue
        nid = new_id(src, url)
        if nid != oid:
            diffs.append((nid, src, url))
    print('d1: %d rows, %d id updates pending%s, %d url-less skipped'
          % (len(rows), len(diffs), ' (dry)' if dry else '', skipped))
    if dry or not diffs:
        return len(diffs)
    for i, (nid, src, url) in enumerate(diffs, 1):
        store.run('UPDATE jobs SET id = ? WHERE source = ? AND url = ?', [nid, src, url])
        if i % 200 == 0:
            print('  updated %d/%d' % (i, len(diffs)))
            time.sleep(0.05)
    print('d1: done, %d rows re-keyed' % len(diffs))
    return len(diffs)


def main():
    args = sys.argv[1:]
    dry = '--dry' in args
    local = '--local' in args and args[args.index('--local') + 1] or None
    if '--apply' not in args and not dry:
        print(__doc__)
        return 2
    if local:
        from d1 import Local
        store = Local(local)
    elif not dry:
        from d1 import D1, load_creds
        t, acct, db_id = load_creds()
        store = D1(t, acct, db_id)
    else:
        store = None  # dry: only need the feed preview + a D1 count if reachable
        if '--no-d1' not in args:
            try:
                from d1 import D1, load_creds
                t, acct, db_id = load_creds()
                store = D1(t, acct, db_id)
            except Exception as e:
                print('d1 preview skipped:', e)
    rekey_feed(dry=dry)
    if store is not None:
        migrate_d1(store, dry=dry)
    return 0


if __name__ == '__main__':
    sys.exit(main())
