#!/usr/bin/env python3
"""URL liveness verification for JobZone jobs (Cloudflare D1 mirror).

Policy (Andreas 2026-12-19, tuned with real data later):
- queue: status='active' AND (never verified OR last check > RECHECK_DAYS ago),
  unverified/oldest first, capped per pass (rate-friendly)
- HTTP GET with a browser UA, TIMEOUT seconds:
    2xx/3xx             -> ok    : verify_fails=0, status='active', dead_since=NULL
    404 / 410           -> dead  : verify_fails+=1; at STRIKES consecutive hits
                                   -> status='dead', dead_since=now
    403/429/5xx/timeout -> error : logged only, NEVER counts as death
                                   (anti-bot false positives must not kill jobs)
- every check is appended to verify_log
- sweep: jobs 'dead' longer than DEAD_DAYS are deleted
- CLI:
    python3 d1verify.py                          # live D1, default limit 40
    python3 d1verify.py --limit 3                # small live batch
    python3 d1verify.py --local /tmp/jz.db       # against a SQLite mirror
    python3 d1verify.py --dry                    # select + check, no writes
"""
import argparse, os, sys, time, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from d1 import D1, Local, load_creds

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')
RECHECK_DAYS = 14   # re-verify an 'ok' job after this many days
DEAD_DAYS = 7       # delete a job this long after it was marked dead
STRIKES = 2         # consecutive 404/410 hits before marking dead
TIMEOUT = 20        # seconds per URL check
POLITENESS = 0.4    # pause between URL checks


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def connect(local=None):
    if local:
        return Local(local)
    return D1(*load_creds())


def ensure_schema(db):
    """dead_since was added after the first schema rollout; idempotent."""
    try:
        db.run('ALTER TABLE jobs ADD COLUMN dead_since TEXT')
    except Exception:
        pass  # column already exists


def check_url(url, timeout=TIMEOUT):
    if not str(url or '').lower().startswith(('http://', 'https://')):
        return 'error', 0, 'not an http(s) URL'   # e.g. javascript: — never fetch (review P0-2)
    req = urllib.request.Request(url, headers={
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8',
    })
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return 'ok', r.status, ''
    except urllib.error.HTTPError as e:
        if e.code in (404, 410):
            return 'dead', e.code, ''
        return 'error', e.code, str(getattr(e, 'reason', '') or '')[:80]
    except Exception as e:
        return 'error', 0, str(e)[:80]


def queue(db, limit, recheck_days):
    cut = (datetime.now(timezone.utc) - timedelta(days=recheck_days)).isoformat(timespec='seconds')
    return db.run(
        "SELECT id, url, title, source, verify_fails FROM jobs "
        "WHERE status='active' AND (last_verified_at IS NULL OR last_verified_at < ?) "
        "ORDER BY COALESCE(last_verified_at,'') ASC, last_seen_at DESC LIMIT ?",
        [cut, limit])


def record(db, job, outcome, code, note, dry):
    """Persist one check result. Returns True if this check marked the job dead."""
    vf = int(job.get('verify_fails') or 0)
    marked = False
    if outcome == 'dead':
        vf += 1
        marked = vf >= STRIKES
    if not dry:
        db.run('INSERT INTO verify_log (job_id, checked_at, http_status, outcome, note) '
               'VALUES (?,?,?,?,?)',
               [job['id'], now_iso(), code or None, outcome, (note or '')[:200]])
        if outcome == 'ok':
            db.run("UPDATE jobs SET last_verified_at=?, verify_fails=0, "
                   "status='active', dead_since=NULL WHERE id=?",
                   [now_iso(), job['id']])
        elif outcome == 'dead':
            db.run("UPDATE jobs SET last_verified_at=?, verify_fails=?, "
                   "status=CASE WHEN ?=1 THEN 'dead' ELSE status END, "
                   "dead_since=CASE WHEN ?=1 AND dead_since IS NULL THEN ? "
                   "ELSE dead_since END WHERE id=?",
                   [now_iso(), vf, int(marked), int(marked), now_iso(), job['id']])
        # 'error' intentionally never touches status/verify_fails
    return marked


def sweep(db, dead_days, dry):
    """Delete jobs that have been 'dead' for longer than dead_days. Returns count."""
    cut = (datetime.now(timezone.utc) - timedelta(days=dead_days)).isoformat(timespec='seconds')
    dead = db.run("SELECT id FROM jobs WHERE status='dead' AND dead_since IS NOT NULL "
                  "AND dead_since < ?", [cut])
    if not dry:
        ids = [r['id'] for r in dead]
        for i in range(0, len(ids), 90):  # D1 caps queries at 100 bind params
            batch = ids[i:i + 90]
            db.run('DELETE FROM jobs WHERE id IN (' + ','.join('?' * len(batch)) + ')', batch)
    return len(dead)


def run_pass(db, limit=40, dry=False, recheck_days=RECHECK_DAYS, dead_days=DEAD_DAYS):
    ensure_schema(db)
    stats = {'checked': 0, 'ok': 0, 'dead': 0, 'error': 0,
             'marked_dead': 0, 'deleted': 0}
    for j in queue(db, limit, recheck_days):
        outcome, code, note = check_url(j['url'])
        if record(db, j, outcome, code, note, dry):
            stats['marked_dead'] += 1
        stats['checked'] += 1
        stats[outcome] += 1
        time.sleep(POLITENESS)
    stats['deleted'] = sweep(db, dead_days, dry)
    return stats


def main():
    ap = argparse.ArgumentParser(description='JobZone D1 URL liveness verification')
    ap.add_argument('--limit', type=int, default=40)
    ap.add_argument('--local', metavar='PATH', help='SQLite mirror instead of D1')
    ap.add_argument('--dry', action='store_true', help='check without writing')
    ap.add_argument('--recheck-days', type=int, default=RECHECK_DAYS)
    ap.add_argument('--dead-days', type=int, default=DEAD_DAYS)
    a = ap.parse_args()
    db = connect(a.local)
    s = run_pass(db, limit=a.limit, dry=a.dry,
                 recheck_days=a.recheck_days, dead_days=a.dead_days)
    print('verify: %s' % s)


if __name__ == '__main__':
    main()
