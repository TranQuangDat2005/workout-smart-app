-- Feature 025 fixed-point units: mass/nutrients in mg, energy in milli-kcal,
-- and macro percentages in basis points. Strict tables reject fractional values.
CREATE TABLE f025_profile (
    id TEXT PRIMARY KEY CHECK (id = 'local'),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

INSERT INTO f025_profile (id) VALUES ('local');

CREATE TABLE f025_food (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES f025_profile(id) ON DELETE RESTRICT,
    archived_at TEXT,
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE f025_food_version (
    food_id TEXT NOT NULL REFERENCES f025_food(id) ON DELETE RESTRICT,
    version INTEGER NOT NULL CHECK (version > 0),
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    base_mg INTEGER NOT NULL CHECK (base_mg > 0),
    raw_p_mg INTEGER CHECK (raw_p_mg BETWEEN 0 AND base_mg),
    raw_c_mg INTEGER CHECK (raw_c_mg BETWEEN 0 AND base_mg),
    raw_f_mg INTEGER CHECK (raw_f_mg BETWEEN 0 AND base_mg),
    raw_energy_mcal INTEGER CHECK (raw_energy_mcal >= 0),
    p100_mg INTEGER CHECK (p100_mg BETWEEN 0 AND 100000),
    c100_mg INTEGER CHECK (c100_mg BETWEEN 0 AND 100000),
    f100_mg INTEGER CHECK (f100_mg BETWEEN 0 AND 100000),
    energy100_mcal INTEGER CHECK (energy100_mcal BETWEEN 0 AND 1000000),
    allergen_state TEXT NOT NULL DEFAULT 'unknown'
        CHECK (allergen_state IN ('verified', 'unknown', 'needs_input')),
    allergen_json TEXT NOT NULL DEFAULT '[]',
    provenance TEXT NOT NULL CHECK (length(trim(provenance)) > 0),
    verification TEXT NOT NULL CHECK (verification IN ('verified', 'unverified', 'needs_input')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (food_id, version),
    CHECK (
        verification <> 'verified' OR (
            raw_p_mg IS NOT NULL AND raw_c_mg IS NOT NULL AND raw_f_mg IS NOT NULL
            AND raw_energy_mcal IS NOT NULL AND p100_mg IS NOT NULL AND c100_mg IS NOT NULL
            AND f100_mg IS NOT NULL AND energy100_mcal IS NOT NULL
        )
    )
) STRICT, WITHOUT ROWID;

-- REPLACE can bypass delete triggers when recursive triggers are disabled.
CREATE TRIGGER trg_f025_food_version_no_replace
BEFORE INSERT ON f025_food_version
WHEN EXISTS (
    SELECT 1 FROM f025_food_version WHERE food_id = NEW.food_id AND version = NEW.version
)
BEGIN
    SELECT RAISE(ABORT, 'food_version_immutable');
END;

CREATE TRIGGER trg_f025_food_version_no_update
BEFORE UPDATE ON f025_food_version
BEGIN
    SELECT RAISE(ABORT, 'food_version_immutable');
END;

CREATE TRIGGER trg_f025_food_version_no_delete
BEFORE DELETE ON f025_food_version
BEGIN
    SELECT RAISE(ABORT, 'food_version_immutable');
END;

CREATE TABLE f025_unit_conversion (
    food_id TEXT NOT NULL,
    food_version INTEGER NOT NULL CHECK (food_version > 0),
    unit_code TEXT NOT NULL CHECK (length(trim(unit_code)) > 0),
    mg_per_unit INTEGER NOT NULL CHECK (mg_per_unit > 0),
    verification TEXT NOT NULL CHECK (verification IN ('verified', 'unverified', 'needs_input')),
    PRIMARY KEY (food_id, food_version, unit_code),
    FOREIGN KEY (food_id, food_version) REFERENCES f025_food_version(food_id, version) ON DELETE RESTRICT
) STRICT;

CREATE TABLE f025_pantry_item (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES f025_profile(id) ON DELETE RESTRICT,
    food_id TEXT NOT NULL REFERENCES f025_food(id) ON DELETE RESTRICT,
    stock_mg INTEGER NOT NULL DEFAULT 0 CHECK (stock_mg >= 0),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
    legacy_meta_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (profile_id, food_id)
) STRICT;

-- Date checks enforce storage shape. Rust validates calendar dates and time zones.
CREATE TABLE f025_target_revision (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES f025_profile(id) ON DELETE RESTRICT,
    effective_local_date TEXT NOT NULL
        CHECK (effective_local_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    timezone TEXT NOT NULL CHECK (length(trim(timezone)) > 0),
    sequence INTEGER NOT NULL CHECK (sequence > 0),
    tdee_mcal INTEGER NOT NULL CHECK (tdee_mcal > 0),
    adjustment_mcal INTEGER NOT NULL,
    target_mcal INTEGER NOT NULL CHECK (target_mcal > 0),
    p_bp INTEGER NOT NULL CHECK (p_bp BETWEEN 0 AND 10000),
    c_bp INTEGER NOT NULL CHECK (c_bp BETWEEN 0 AND 10000),
    f_bp INTEGER NOT NULL CHECK (f_bp BETWEEN 0 AND 10000),
    feature024_ref TEXT NOT NULL CHECK (length(trim(feature024_ref)) > 0),
    confirmed_at TEXT NOT NULL,
    CHECK (p_bp + c_bp + f_bp = 10000),
    CHECK (target_mcal = tdee_mcal + adjustment_mcal)
) STRICT, WITHOUT ROWID;

CREATE UNIQUE INDEX idx_f025_target_effective
ON f025_target_revision(profile_id, effective_local_date DESC, sequence DESC);

CREATE TRIGGER trg_f025_target_revision_no_replace
BEFORE INSERT ON f025_target_revision
WHEN EXISTS (SELECT 1 FROM f025_target_revision WHERE id = NEW.id)
     OR EXISTS (
         SELECT 1 FROM f025_target_revision
         WHERE profile_id = NEW.profile_id AND effective_local_date = NEW.effective_local_date
             AND sequence = NEW.sequence
     )
BEGIN
    SELECT RAISE(ABORT, 'target_revision_immutable');
END;

CREATE TRIGGER trg_f025_target_revision_no_update
BEFORE UPDATE ON f025_target_revision
BEGIN
    SELECT RAISE(ABORT, 'target_revision_immutable');
END;

CREATE TRIGGER trg_f025_target_revision_no_delete
BEFORE DELETE ON f025_target_revision
BEGIN
    SELECT RAISE(ABORT, 'target_revision_immutable');
END;

CREATE TABLE f025_daily_plan (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES f025_profile(id) ON DELETE RESTRICT,
    local_date TEXT NOT NULL CHECK (local_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    timezone TEXT NOT NULL CHECK (length(trim(timezone)) > 0),
    state TEXT NOT NULL DEFAULT 'Draft' CHECK (state IN ('Draft', 'Active', 'Archived')),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE f025_planned_meal (
    id TEXT PRIMARY KEY,
    plan_id TEXT NOT NULL REFERENCES f025_daily_plan(id) ON DELETE RESTRICT,
    label TEXT NOT NULL CHECK (length(trim(label)) > 0),
    sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    state TEXT NOT NULL DEFAULT 'Planned' CHECK (state IN ('Planned', 'Completed', 'Skipped')),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE f025_planned_component (
    id TEXT PRIMARY KEY,
    meal_id TEXT NOT NULL REFERENCES f025_planned_meal(id) ON DELETE RESTRICT,
    food_id TEXT NOT NULL,
    food_version INTEGER NOT NULL CHECK (food_version > 0),
    planned_mg INTEGER NOT NULL CHECK (planned_mg > 0),
    p_mg INTEGER NOT NULL CHECK (p_mg >= 0),
    c_mg INTEGER NOT NULL CHECK (c_mg >= 0),
    f_mg INTEGER NOT NULL CHECK (f_mg >= 0),
    energy_mcal INTEGER NOT NULL CHECK (energy_mcal >= 0),
    FOREIGN KEY (food_id, food_version) REFERENCES f025_food_version(food_id, version) ON DELETE RESTRICT
) STRICT;

CREATE TABLE f025_meal_state_event (
    id TEXT PRIMARY KEY,
    meal_id TEXT NOT NULL REFERENCES f025_planned_meal(id) ON DELETE RESTRICT,
    from_state TEXT NOT NULL,
    to_state TEXT NOT NULL,
    operation_id TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CHECK (
        (from_state = 'Planned' AND to_state IN ('Completed', 'Skipped'))
        OR (from_state IN ('Completed', 'Skipped') AND to_state = 'Planned')
    )
) STRICT;

CREATE INDEX idx_f025_food_name ON f025_food_version(name COLLATE NOCASE);
CREATE UNIQUE INDEX idx_f025_plan_date ON f025_daily_plan(profile_id, local_date);
CREATE INDEX idx_f025_pantry_food ON f025_pantry_item(food_id);
CREATE INDEX idx_f025_meal_order ON f025_planned_meal(plan_id, sort_order);
CREATE INDEX idx_f025_component_meal ON f025_planned_component(meal_id);
CREATE INDEX idx_f025_component_food ON f025_planned_component(food_id, food_version);
CREATE INDEX idx_f025_state_event_meal ON f025_meal_state_event(meal_id, created_at);
