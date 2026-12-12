-- Feature 025 event foundation. Migration 015 remains immutable.
ALTER TABLE f025_food_version ADD COLUMN food_kind TEXT NOT NULL DEFAULT 'single'
    CHECK (food_kind IN ('single', 'composite'));
ALTER TABLE f025_food_version ADD COLUMN dietary_json TEXT NOT NULL DEFAULT '[]';

CREATE TABLE f025_mutation_receipt (
    idempotency_key TEXT PRIMARY KEY CHECK (length(trim(idempotency_key)) > 0),
    operation_id TEXT NOT NULL UNIQUE CHECK (length(trim(operation_id)) > 0),
    operation_type TEXT NOT NULL CHECK (length(trim(operation_type)) > 0),
    payload_hash TEXT NOT NULL CHECK (length(payload_hash) = 64),
    result_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT, WITHOUT ROWID;

CREATE TABLE f025_pantry_movement (
    id TEXT PRIMARY KEY,
    pantry_item_id TEXT NOT NULL REFERENCES f025_pantry_item(id) ON DELETE RESTRICT,
    operation_id TEXT NOT NULL,
    delta_mg INTEGER NOT NULL CHECK (delta_mg <> 0),
    balance_after_mg INTEGER NOT NULL CHECK (balance_after_mg >= 0),
    reason TEXT NOT NULL CHECK (reason IN ('adjustment', 'consumption', 'correction', 'reversal')),
    consumption_event_id TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (pantry_item_id, operation_id)
) STRICT;

CREATE TABLE f025_consumption_event (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES f025_profile(id) ON DELETE RESTRICT,
    stream_id TEXT NOT NULL,
    sequence INTEGER NOT NULL CHECK (sequence > 0),
    operation_id TEXT NOT NULL UNIQUE,
    local_date TEXT NOT NULL
        CHECK (local_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    timezone TEXT NOT NULL CHECK (length(trim(timezone)) > 0),
    meal_id TEXT REFERENCES f025_planned_meal(id) ON DELETE RESTRICT,
    event_type TEXT NOT NULL CHECK (event_type IN ('Recorded', 'Corrected', 'Reversed')),
    replaces_event_id TEXT REFERENCES f025_consumption_event(id) ON DELETE RESTRICT,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (stream_id, sequence),
    CHECK ((event_type = 'Recorded' AND replaces_event_id IS NULL)
        OR (event_type IN ('Corrected', 'Reversed') AND replaces_event_id IS NOT NULL))
) STRICT;

CREATE TABLE f025_eaten_component (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES f025_consumption_event(id) ON DELETE RESTRICT,
    planned_component_id TEXT REFERENCES f025_planned_component(id) ON DELETE RESTRICT,
    food_id TEXT NOT NULL,
    food_version INTEGER NOT NULL CHECK (food_version > 0),
    food_name TEXT NOT NULL CHECK (length(trim(food_name)) > 0),
    actual_mg INTEGER NOT NULL CHECK (actual_mg > 0),
    p_mg INTEGER NOT NULL CHECK (p_mg >= 0),
    c_mg INTEGER NOT NULL CHECK (c_mg >= 0),
    f_mg INTEGER NOT NULL CHECK (f_mg >= 0),
    energy_mcal INTEGER NOT NULL CHECK (energy_mcal >= 0),
    source TEXT NOT NULL CHECK (source IN ('Pantry', 'External', 'Other')),
    classification TEXT NOT NULL
        CHECK (classification IN ('matched', 'partial', 'replacement', 'additional', 'unplanned')),
    conversion_json TEXT NOT NULL DEFAULT '{}',
    note TEXT,
    FOREIGN KEY (food_id, food_version) REFERENCES f025_food_version(food_id, version) ON DELETE RESTRICT
) STRICT;

CREATE INDEX idx_f025_food_current ON f025_food(profile_id, archived_at, revision);
CREATE INDEX idx_f025_movement_item ON f025_pantry_movement(pantry_item_id, created_at);
CREATE INDEX idx_f025_consumption_day ON f025_consumption_event(profile_id, local_date, created_at);
CREATE INDEX idx_f025_consumption_stream ON f025_consumption_event(stream_id, sequence);
CREATE INDEX idx_f025_eaten_event ON f025_eaten_component(event_id);

CREATE TRIGGER trg_f025_pantry_movement_no_update BEFORE UPDATE ON f025_pantry_movement
BEGIN SELECT RAISE(ABORT, 'pantry_movement_append_only'); END;
CREATE TRIGGER trg_f025_pantry_movement_no_delete BEFORE DELETE ON f025_pantry_movement
BEGIN SELECT RAISE(ABORT, 'pantry_movement_append_only'); END;
CREATE TRIGGER trg_f025_consumption_event_no_update BEFORE UPDATE ON f025_consumption_event
BEGIN SELECT RAISE(ABORT, 'consumption_event_append_only'); END;
CREATE TRIGGER trg_f025_consumption_event_no_delete BEFORE DELETE ON f025_consumption_event
BEGIN SELECT RAISE(ABORT, 'consumption_event_append_only'); END;
CREATE TRIGGER trg_f025_eaten_component_no_update BEFORE UPDATE ON f025_eaten_component
BEGIN SELECT RAISE(ABORT, 'eaten_component_snapshot_immutable'); END;
CREATE TRIGGER trg_f025_eaten_component_no_delete BEFORE DELETE ON f025_eaten_component
BEGIN SELECT RAISE(ABORT, 'eaten_component_snapshot_immutable'); END;
