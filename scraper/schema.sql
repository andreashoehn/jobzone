-- JobZone D1 schema (SQLite dialect).
-- Apply manually:  wrangler d1 execute jobzone --file=scraper/schema.sql
-- or automatically: python3 scraper/import_to_d1.py (applies schema before import)

CREATE TABLE IF NOT EXISTS jobs (
  id               TEXT PRIMARY KEY,              -- stable sc-<hash> id
  source           TEXT NOT NULL,                 -- adzuna | arbeitsagentur.de | jobmensa.de | jobs.de
  url              TEXT NOT NULL,                 -- original ad URL (used for liveness checks)
  title            TEXT NOT NULL,
  company          TEXT,
  city             TEXT,
  country          TEXT,                          -- ISO country, e.g. 'DE'
  category         TEXT,
  job_type         TEXT,
  work_mode        TEXT,                          -- onsite | remote | hybrid ...
  salary_min       REAL,
  salary_max       REAL,
  salary_unit      TEXT,
  salary_negotiable INTEGER NOT NULL DEFAULT 0,
  reloc_ok         INTEGER NOT NULL DEFAULT 0,
  promoted         INTEGER NOT NULL DEFAULT 0,
  description      TEXT,
  requirements     TEXT,                          -- JSON array
  languages        TEXT,                          -- JSON array
  posted_raw       TEXT,                          -- original 'posted' value from the feed
  applies          INTEGER,
  meta             TEXT NOT NULL DEFAULT '{}',    -- anything not mapped to a column (future-proof)
  first_seen_at    TEXT NOT NULL,                 -- when we first saw it (scrapedAt at import)
  last_seen_at     TEXT,                          -- last time it appeared in a source feed
  last_verified_at TEXT,                          -- last successful URL check; NULL = never
  verify_fails     INTEGER NOT NULL DEFAULT 0,    -- consecutive failed URL checks
  dead_since       TEXT,                          -- set when status flips to 'dead', row deleted DEAD_DAYS later
  status           TEXT NOT NULL DEFAULT 'active',-- active | unverified | dead
  content_hash     TEXT,                          -- title|company|city|desc fingerprint
  page_path        TEXT                           -- /job/<id>.html once the page is generated
);

CREATE UNIQUE INDEX IF NOT EXISTS jobs_source_url ON jobs(source, url);
CREATE INDEX IF NOT EXISTS jobs_verify_q ON jobs(status, last_verified_at);
CREATE INDEX IF NOT EXISTS jobs_geo      ON jobs(country, city);
CREATE INDEX IF NOT EXISTS jobs_seen     ON jobs(last_seen_at);

-- dropped 2026-12-19 (redundant prefixes, save index-write cost on every upsert):
--   jobs_source is a prefix of jobs_source_url (source, url)  -> source-only queries use the composite
--   jobs_status is a prefix of jobs_verify_q (status, last_verified_at) -> status-only queries use the composite
-- DROP IF EXISTS migrates databases that still carry them
DROP INDEX IF EXISTS jobs_source;
DROP INDEX IF EXISTS jobs_status;

-- Every URL check leaves a trace (cheap; gives history for tuning the dead policy)
CREATE TABLE IF NOT EXISTS verify_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id      TEXT NOT NULL,
  checked_at  TEXT NOT NULL,
  http_status INTEGER,
  outcome     TEXT NOT NULL,        -- ok | dead | error
  note        TEXT
);
CREATE INDEX IF NOT EXISTS verify_log_job ON verify_log(job_id, checked_at);

-- One row per scraper run
CREATE TABLE IF NOT EXISTS scrape_runs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at  TEXT,
  finished_at TEXT,
  source      TEXT,
  new_jobs    INTEGER DEFAULT 0,
  updated     INTEGER DEFAULT 0,
  verified    INTEGER DEFAULT 0,
  dead        INTEGER DEFAULT 0,
  note        TEXT
);
