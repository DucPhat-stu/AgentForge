CREATE TABLE schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL,
    checksum TEXT NOT NULL
);

CREATE TABLE runs (
    id TEXT NOT NULL PRIMARY KEY,
    created TEXT NOT NULL,
    domain TEXT NOT NULL CHECK (domain IN ('law_vn', 'law_eu', 'law_compare', 'generic')),
    effort TEXT NOT NULL CHECK (effort IN ('low', 'medium', 'high')),
    profile TEXT NOT NULL CHECK (profile IN ('free', 'hybrid', 'paid')),
    status TEXT NOT NULL CHECK (status IN (
        'queued', 'running', 'waiting_approval', 'revising', 'completed',
        'completed_with_warnings', 'failed', 'cancelled', 'budget_exceeded'
    )),
    user_prompt TEXT NOT NULL
);
CREATE INDEX idx_runs_status_created ON runs(status, created DESC);

CREATE TABLE steps (
    id TEXT NOT NULL PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES runs(id),
    name TEXT NOT NULL,
    model TEXT,
    tier TEXT,
    status TEXT NOT NULL,
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    cost_usd REAL NOT NULL DEFAULT 0,
    started TEXT,
    ended TEXT
);
CREATE INDEX idx_steps_run ON steps(run_id);

CREATE TABLE sources (
    id TEXT NOT NULL PRIMARY KEY,
    connector TEXT NOT NULL,
    external_id TEXT NOT NULL,
    title TEXT NOT NULL,
    url TEXT,
    retrieved TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    cache_path TEXT NOT NULL,
    effective_from TEXT,
    status TEXT NOT NULL,
    UNIQUE (connector, external_id, content_hash)
);
CREATE INDEX idx_sources_lookup ON sources(connector, external_id, effective_from);

CREATE TABLE claims (
    id TEXT NOT NULL PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES runs(id),
    text TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('QUOTE', 'PARAPHRASE', 'ANALYSIS')),
    label TEXT NOT NULL CHECK (label IN (
        'VERIFIED_QUOTE', 'VERIFIED_SOURCE', 'UNVERIFIED', 'UNSUPPORTED', 'FABRICATED'
    )),
    source_id TEXT REFERENCES sources(id),
    locator TEXT,
    note TEXT
);
CREATE INDEX idx_claims_run ON claims(run_id, label);

CREATE TABLE schedules (
    id TEXT NOT NULL PRIMARY KEY,
    spec_path TEXT NOT NULL,
    enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
    last_run TEXT,
    next_run TEXT
);

CREATE TABLE schedule_runs (
    id TEXT NOT NULL PRIMARY KEY,
    schedule_id TEXT NOT NULL REFERENCES schedules(id),
    run_id TEXT REFERENCES runs(id),
    due TEXT NOT NULL,
    started TEXT,
    status TEXT NOT NULL,
    UNIQUE (schedule_id, due)
);

CREATE TABLE sent_items (
    schedule_id TEXT NOT NULL REFERENCES schedules(id),
    source_id TEXT NOT NULL REFERENCES sources(id),
    sent TEXT NOT NULL,
    PRIMARY KEY (schedule_id, source_id)
);

CREATE TABLE usage (
    id TEXT NOT NULL PRIMARY KEY,
    run_id TEXT REFERENCES runs(id),
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    prompt_tokens INTEGER NOT NULL,
    completion_tokens INTEGER NOT NULL,
    cost_usd REAL NOT NULL,
    ts TEXT NOT NULL
);
CREATE INDEX idx_usage_ts ON usage(ts DESC);
CREATE INDEX idx_usage_run ON usage(run_id);

CREATE TABLE eval_results (
    id TEXT NOT NULL PRIMARY KEY,
    case_id TEXT NOT NULL,
    run_id TEXT NOT NULL REFERENCES runs(id),
    metrics_json TEXT NOT NULL,
    ts TEXT NOT NULL
);

CREATE VIRTUAL TABLE vault_notes_fts USING fts5(
    note_id UNINDEXED, title, tags, l0, l1, body,
    tokenize = 'unicode61 remove_diacritics 0'
);
