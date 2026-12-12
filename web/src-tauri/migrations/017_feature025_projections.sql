-- Rebuildable projections and compatibility cutover metadata for Feature 025.
CREATE TABLE f025_eaten_record (
    stream_id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES f025_profile(id) ON DELETE RESTRICT,
    local_date TEXT NOT NULL,
    meal_id TEXT REFERENCES f025_planned_meal(id) ON DELETE RESTRICT,
    effective_event_id TEXT NOT NULL REFERENCES f025_consumption_event(id) ON DELETE RESTRICT,
    status TEXT NOT NULL CHECK (status IN ('active', 'reversed')),
    energy_mcal INTEGER NOT NULL DEFAULT 0 CHECK (energy_mcal >= 0),
    p_mg INTEGER NOT NULL DEFAULT 0 CHECK (p_mg >= 0),
    c_mg INTEGER NOT NULL DEFAULT 0 CHECK (c_mg >= 0),
    f_mg INTEGER NOT NULL DEFAULT 0 CHECK (f_mg >= 0),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT, WITHOUT ROWID;

CREATE TABLE f025_daily_summary (
    profile_id TEXT NOT NULL REFERENCES f025_profile(id) ON DELETE RESTRICT,
    local_date TEXT NOT NULL,
    target_energy_mcal INTEGER NOT NULL DEFAULT 0 CHECK (target_energy_mcal >= 0),
    planned_energy_mcal INTEGER NOT NULL DEFAULT 0 CHECK (planned_energy_mcal >= 0),
    eaten_energy_mcal INTEGER NOT NULL DEFAULT 0 CHECK (eaten_energy_mcal >= 0),
    remaining_energy_mcal INTEGER NOT NULL DEFAULT 0 CHECK (remaining_energy_mcal >= 0),
    over_energy_mcal INTEGER NOT NULL DEFAULT 0 CHECK (over_energy_mcal >= 0),
    forecast_energy_mcal INTEGER NOT NULL DEFAULT 0 CHECK (forecast_energy_mcal >= 0),
    p_mg INTEGER NOT NULL DEFAULT 0 CHECK (p_mg >= 0),
    c_mg INTEGER NOT NULL DEFAULT 0 CHECK (c_mg >= 0),
    f_mg INTEGER NOT NULL DEFAULT 0 CHECK (f_mg >= 0),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (profile_id, local_date)
) STRICT, WITHOUT ROWID;

CREATE TABLE f025_source_map (
    source_kind TEXT NOT NULL,
    source_id TEXT NOT NULL,
    target_table TEXT NOT NULL,
    target_id TEXT NOT NULL,
    source_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (source_kind, source_id),
    UNIQUE (target_table, target_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE f025_cutover_state (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    mode TEXT NOT NULL DEFAULT 'compatibility' CHECK (mode IN ('compatibility', 'relational')),
    backfill_hash TEXT,
    reconciled_at TEXT,
    cutover_at TEXT
) STRICT;
INSERT INTO f025_cutover_state(singleton) VALUES(1);

CREATE INDEX idx_f025_eaten_day ON f025_eaten_record(profile_id, local_date);
CREATE INDEX idx_f025_summary_day ON f025_daily_summary(local_date);
