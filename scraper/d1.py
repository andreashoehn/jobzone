"""Minimal Cloudflare D1 client + local SQLite fallback. No dependencies.

Credentials (never hardcode, never commit):
  1) env vars: CF_API_TOKEN, CF_ACCOUNT_ID, D1_DATABASE_ID
  2) scraper/cf.json  ->  {"api_token": "...", "account_id": "...", "database_id": "..."}
     (chmod 600, gitignored)

Local mode uses the same .run() interface against a SQLite file, so the whole
pipeline can be tested before touching Cloudflare (D1 is SQLite underneath).
"""
import json, os, sqlite3, time, urllib.request, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
API_URL = "https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{database}/query"


def load_creds(path=None):
    env = (os.environ.get("CF_API_TOKEN"), os.environ.get("CF_ACCOUNT_ID"),
           os.environ.get("D1_DATABASE_ID"))
    if all(env):
        return env
    p = path or os.path.join(HERE, "cf.json")
    if os.path.exists(p):
        with open(p, encoding="utf-8") as f:
            c = json.load(f)
        return c["api_token"], c["account_id"], c["database_id"]
    raise RuntimeError("D1 credentials missing: set CF_API_TOKEN / CF_ACCOUNT_ID / "
                     "D1_DATABASE_ID or create scraper/cf.json "
                     "{api_token, account_id, database_id}")


class D1:
    """Remote Cloudflare D1 via the REST API (Bearer token)."""

    def __init__(self, token, account_id, database_id, retries=4):
        self.url = API_URL.format(account=account_id, database=database_id)
        self.token = token
        self.retries = retries

    def run(self, sql, params=None):
        body = json.dumps({"sql": sql, "params": params or []}).encode("utf-8")
        last = None
        for attempt in range(self.retries):
            req = urllib.request.Request(self.url, data=body, headers={
                "Authorization": "Bearer " + self.token,
                "Content-Type": "application/json",
            })
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    data = json.loads(r.read())
                if not data.get("success"):
                    raise RuntimeError("D1 error: %s" % json.dumps(data.get("errors")))
                res = data["result"]
                if isinstance(res, list):
                    res = res[0] if res else {}
                return res.get("results", [])
            except urllib.error.HTTPError as e:
                last = e
                if e.code in (429, 500, 502, 503):
                    time.sleep(1.5 * (attempt + 1))
                    continue
                try:
                    detail = e.read()[:300].decode("utf-8", "replace")
                except Exception:
                    detail = ""
                raise RuntimeError("D1 HTTP %s: %s" % (e.code, detail))
            except (urllib.error.URLError, TimeoutError, OSError) as e:
                last = e
                time.sleep(1.5 * (attempt + 1))
        raise RuntimeError("D1 retries exhausted: %s" % last)


class Local:
    """Local SQLite file (or ':memory:') - same .run() interface as D1."""

    def __init__(self, path):
        self.con = sqlite3.connect(path)
        self.con.row_factory = sqlite3.Row

    def run(self, sql, params=None):
        cur = self.con.execute(sql, list(params or []))
        rows = [dict(r) for r in cur.fetchall()]
        self.con.commit()
        return rows
