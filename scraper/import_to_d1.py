"""Migrate data/scraped.json -> Cloudflare D1 (or local SQLite for testing).

Usage:
  python3 import_to_d1.py --local /tmp/jz.db     # test against a SQLite file
  python3 import_to_d1.py --dry-run              # build everything, write nothing
  python3 import_to_d1.py                        # live D1 import (cf.json / env creds)

Idempotent: re-running updates existing jobs (matched by id, and by source+url).
A job marked 'dead' that reappears in a feed is automatically set back to 'active'.

Incremental by default (since 2026-12-19): jobs whose content_hash is unchanged
in the DB are skipped entirely, so a re-sync on a quiet day costs ~0 D1 row
writes. Use --full to force a full re-upsert of every job.
Note: skipping means last_seen_at is NOT refreshed for unchanged jobs; it only
bumps when content changes (it is used solely as a sort fallback in d1verify).
"""
import argparse, hashlib, json, os, sys, time
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from d1 import D1, Local, load_creds

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
SCHEMA = os.path.join(HERE, "schema.sql")
DATA = os.path.join(REPO, "data", "scraped.json")

COLUMNS = ["id", "source", "url", "title", "company", "city", "country", "category",
           "job_type", "work_mode", "salary_min", "salary_max", "salary_unit",
           "salary_negotiable", "reloc_ok", "promoted", "description", "requirements",
           "languages", "posted_raw", "applies", "meta", "first_seen_at", "last_seen_at",
           "status", "content_hash"]
# columns refreshed on conflict (id is the key; first_seen_at is immutable;
# status handled by its own CASE so 'dead' jobs are only revived, never reset)
UPDATE_COLS = [c for c in COLUMNS if c not in ("id", "first_seen_at", "status")]


def to_num(v):
    """Coerce a salary value to float. jobs.de sends Price objects like
    {'__typename': 'Price', 'number': '15.000000', 'currency_code': 'EUR'}."""
    if isinstance(v, dict):
        try:
            return float(v.get("number"))
        except (TypeError, ValueError):
            return None
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    return None


def map_job(j, now):
    desc = j.get("desc") or ""
    h = hashlib.sha256("|".join([j.get("title") or "", j.get("company") or "",
                                 j.get("city") or "", desc]).encode("utf-8")).hexdigest()[:16]
    known = {"id", "source", "url", "title", "company", "city", "country", "cat", "type",
             "remote", "salMin", "salMax", "unit", "salNeg", "reloc", "promoted", "desc",
             "reqs", "langs", "posted", "applies", "scrapedAt", "lastSeen", "verified"}
    meta = {k: v for k, v in j.items() if k not in known}
    return {
        "id": j["id"], "source": j["source"], "url": j["url"],
        "title": j.get("title"), "company": j.get("company"), "city": j.get("city"),
        "country": (j.get("country") or "").upper() or None,
        "category": j.get("cat"), "job_type": j.get("type"),
        "work_mode": j.get("remote"),
        "salary_min": to_num(j.get("salMin")), "salary_max": to_num(j.get("salMax")),
        "salary_unit": j.get("unit"),
        "salary_negotiable": 1 if j.get("salNeg") else 0,
        "reloc_ok": 1 if j.get("reloc") else 0,
        "promoted": 1 if j.get("promoted") else 0,
        "description": desc,
        "requirements": json.dumps(j.get("reqs") or [], ensure_ascii=False),
        "languages": json.dumps(j.get("langs") or [], ensure_ascii=False),
        "posted_raw": "" if j.get("posted") is None else str(j.get("posted")),
        "applies": j.get("applies"),
        "meta": json.dumps(meta, ensure_ascii=False),
        "first_seen_at": j.get("scrapedAt") or now,
        "last_seen_at": j.get("lastSeen") or j.get("scrapedAt") or now,
        "status": "active",
        "content_hash": h,
    }


def apply_schema(store):
    """Split schema.sql into statements. Comments are stripped BEFORE splitting,
    so ';' inside a comment can never break a statement."""
    with open(SCHEMA, encoding="utf-8") as f:
        lines = []
        for ln in f.read().splitlines():
            i = ln.find("--")
            if i >= 0:
                ln = ln[:i]
            lines.append(ln)
    n = 0
    for stmt in (s.strip() for s in "\n".join(lines).split(";")):
        if stmt:
            store.run(stmt)
            n += 1
    return n


def adopt_ids(store, rows):
    """Rewrite rows so jobs already present under the same (source, url) reuse the
    existing row id (e.g. when the id scheme drifted between passes), and drop
    within-batch duplicates. Without this the unique index on (source, url)
    rejects the INSERT even though ON CONFLICT(id) would happily update it.
    Paginated so it also works against the D1 REST API (5000 rows/page).
    Returns (rows, collisions)."""
    existing = {}
    off = 0
    while True:
        chunk = store.run("SELECT id, source, url FROM jobs LIMIT 5000 OFFSET ?", [off])
        for r in chunk:
            existing[(r["source"], r["url"])] = r["id"]
        if len(chunk) < 5000:
            break
        off += 5000
    out, pos, collisions = [], {}, 0
    for r in rows:
        key = (r["source"], r["url"])
        eid = existing.get(key)
        if eid and eid != r["id"]:
            r = dict(r)
            r["id"] = eid
            collisions += 1
        if key in pos:
            out[pos[key]] = r  # duplicate within batch → last write wins
        else:
            pos[key] = len(out)
            out.append(r)
    return out, collisions


def build_upsert(rows):
    ph = "(" + ",".join("?" * len(COLUMNS)) + ")"
    sql = ("INSERT INTO jobs (" + ",".join(COLUMNS) + ") VALUES "
           + ",".join(ph for _ in rows)
           + " ON CONFLICT(id) DO UPDATE SET "
           + ",".join(c + "=excluded." + c for c in UPDATE_COLS)
           + ", status=CASE WHEN jobs.status='dead' THEN 'active' ELSE jobs.status END")
    params = []
    for r in rows:
        params.extend(r[c] for c in COLUMNS)
    return sql, params


MAX_VARS = 96  # D1 hard-limits queries at 100 bind params (measured 2026-12-19)


def chunked(rows, max_bytes=40 * 1024):
    """Split rows so each SQL statement stays under BOTH the D1 request size
    limit and SQLite's 999 bind-variable limit."""
    max_rows = max(1, MAX_VARS // len(COLUMNS))
    cur, size = [], 0
    for r in rows:
        sz = sum(len(str(v).encode("utf-8")) if v is not None else 2 for v in r.values()) + 12
        if cur and (size + sz > max_bytes or len(cur) >= max_rows):
            yield cur
            cur, size = [], 0
        cur.append(r)
        size += sz
    if cur:
        yield cur


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--local", metavar="PATH", help="use a local SQLite file instead of D1")
    ap.add_argument("--dry-run", action="store_true", help="build + report, write nothing")
    ap.add_argument("--limit", type=int, help="only import the first N jobs (testing)")
    ap.add_argument("--full", action="store_true",
                    help="force full re-import (ignore content_hash, upsert everything)")
    args = ap.parse_args()

    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with open(DATA, encoding="utf-8") as f:
        jobs = json.load(f)["jobs"]
    if args.limit:
        jobs = jobs[:args.limit]

    if args.local:
        store = Local(args.local)
        mode = "local:" + args.local
    elif args.dry_run:
        store = Local(":memory:")
        mode = "dry-run"
    else:
        t, a, d = load_creds()
        store = D1(t, a, d)
        mode = "d1:%s" % d

    n_stmt = apply_schema(store)
    rows = [map_job(j, now) for j in jobs]

    # collisions: same source+url but different id (e.g. id scheme changed) ->
    # adopt the existing id so the unique index never breaks (shared helper,
    # also used by agent.d1_upsert_jobs)
    rows, collisions = adopt_ids(store, rows)

    # incremental: skip jobs whose content_hash matches what the DB already has
    unchanged = 0
    if not args.full:
        db_hash = {r["id"]: r["content_hash"] for r in store.run(
            "SELECT id, content_hash FROM jobs")}
        keep, rows = [], rows
        for r in rows:
            if db_hash.get(r["id"]) is not None and db_hash.get(r["id"]) == r["content_hash"]:
                unchanged += 1
            else:
                keep.append(r)
        rows = keep

    n_chunks = sum(1 for _ in chunked(rows))
    print("mode=%s  jobs=%d  new+changed=%d  unchanged_skipped=%d  "
          "schema_statements=%d  collisions=%d  chunks=%d" %
          (mode, len(rows) + unchanged, len(rows), unchanged, n_stmt, collisions, n_chunks))

    if args.dry_run:
        return

    done = 0
    if not rows:
        print("nothing changed - 0 D1 writes")
    for chunk in chunked(rows):
        sql, params = build_upsert(chunk)
        store.run(sql, params)
        done += len(chunk)
        print("\rimported %d/%d" % (done, len(rows)), end="", flush=True)
        time.sleep(0.05)  # be polite to the D1 API
    print()

    total = store.run("SELECT COUNT(*) AS n FROM jobs")[0]["n"]
    print("jobs in db: %d" % total)
    for r in store.run("SELECT source, COUNT(*) AS n FROM jobs GROUP BY source ORDER BY n DESC"):
        print("  %-22s %d" % (r["source"], r["n"]))


if __name__ == "__main__":
    main()
