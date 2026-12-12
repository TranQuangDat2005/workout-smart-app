CREATE TABLE exercise (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
    muscle_group TEXT NOT NULL CHECK (length(trim(muscle_group)) BETWEEN 1 AND 80),
    equipment TEXT NOT NULL CHECK (length(trim(equipment)) BETWEEN 1 AND 80),
    measure_type TEXT NOT NULL CHECK (measure_type IN ('reps','duration')),
    provenance TEXT NOT NULL DEFAULT 'local' CHECK (provenance IN ('seed','custom','legacy','local')),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    source_record_version INTEGER NOT NULL CHECK (source_record_version > 0)
);

CREATE TABLE weekly_template (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
    source_record_version INTEGER NOT NULL CHECK (source_record_version > 0)
);

CREATE TABLE workout_day (
    template_id TEXT NOT NULL REFERENCES weekly_template(id) ON DELETE CASCADE,
    weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
    PRIMARY KEY(template_id, weekday)
);

CREATE TABLE planned_exercise (
    template_id TEXT NOT NULL,
    weekday INTEGER NOT NULL,
    position INTEGER NOT NULL CHECK (position >= 0),
    exercise_id TEXT NOT NULL REFERENCES exercise(id),
    target_sets INTEGER NOT NULL CHECK (target_sets BETWEEN 1 AND 100),
    target_reps INTEGER CHECK (target_reps > 0),
    target_duration_seconds INTEGER CHECK (target_duration_seconds > 0),
    rest_seconds INTEGER NOT NULL CHECK (rest_seconds BETWEEN 0 AND 3600),
    PRIMARY KEY(template_id, weekday, position),
    FOREIGN KEY(template_id, weekday) REFERENCES workout_day(template_id, weekday) ON DELETE CASCADE,
    CHECK ((target_reps IS NOT NULL) <> (target_duration_seconds IS NOT NULL))
);

CREATE TABLE day_exception (
    local_date TEXT PRIMARY KEY CHECK (local_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
    exercises_json TEXT NOT NULL,
    source_record_version INTEGER NOT NULL CHECK (source_record_version > 0)
);

CREATE TABLE campaign (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
    status TEXT NOT NULL CHECK (status IN ('draft','queued','active','paused','completed','cancelled')),
    queue_position INTEGER NOT NULL CHECK (queue_position >= 0),
    start_on TEXT NOT NULL,
    duration_weeks INTEGER NOT NULL CHECK (duration_weeks BETWEEN 1 AND 52),
    activated_on TEXT,
    planned_end_on TEXT,
    pause_started_on TEXT,
    complete_after_on TEXT,
    cancel_after_on TEXT,
    snapshot_json TEXT NOT NULL,
    queue_version INTEGER NOT NULL CHECK (queue_version >= 0),
    source_record_version INTEGER NOT NULL CHECK (source_record_version > 0)
);

CREATE TABLE workout_session (
    id TEXT PRIMARY KEY,
    local_date TEXT NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
    status TEXT NOT NULL CHECK (status IN ('active','completed')),
    started_at_utc TEXT NOT NULL,
    ended_at_utc TEXT,
    source_record_version INTEGER NOT NULL CHECK (source_record_version > 0)
);

CREATE TABLE session_exercise_snapshot (
    session_id TEXT NOT NULL REFERENCES workout_session(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (position >= 0),
    exercise_id TEXT NOT NULL,
    target_sets INTEGER NOT NULL CHECK (target_sets BETWEEN 1 AND 100),
    target_reps INTEGER CHECK (target_reps > 0),
    target_duration_seconds INTEGER CHECK (target_duration_seconds > 0),
    rest_seconds INTEGER NOT NULL CHECK (rest_seconds BETWEEN 0 AND 3600),
    PRIMARY KEY(session_id, position),
    CHECK ((target_reps IS NOT NULL) <> (target_duration_seconds IS NOT NULL))
);

CREATE TABLE completed_set (
    session_id TEXT NOT NULL REFERENCES workout_session(id) ON DELETE CASCADE,
    exercise_id TEXT NOT NULL,
    set_number INTEGER NOT NULL CHECK (set_number > 0),
    reps INTEGER CHECK (reps > 0),
    duration_seconds INTEGER CHECK (duration_seconds > 0),
    weight_kg REAL NOT NULL CHECK (weight_kg >= 0),
    rpe REAL CHECK (rpe BETWEEN 1 AND 10),
    rir REAL CHECK (rir BETWEEN 0 AND 10),
    pain_score REAL CHECK (pain_score BETWEEN 0 AND 10),
    completed_at_utc TEXT NOT NULL,
    PRIMARY KEY(session_id, exercise_id, set_number),
    CHECK ((reps IS NOT NULL) <> (duration_seconds IS NOT NULL))
);

CREATE INDEX idx_workout_session_date ON workout_session(local_date, started_at_utc);

CREATE TABLE food_item (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
    calories_per_100g REAL NOT NULL CHECK (calories_per_100g >= 0),
    protein_per_100g REAL NOT NULL CHECK (protein_per_100g >= 0),
    carbs_per_100g REAL NOT NULL CHECK (carbs_per_100g >= 0),
    fat_per_100g REAL NOT NULL CHECK (fat_per_100g >= 0),
    provenance TEXT NOT NULL DEFAULT 'local' CHECK (provenance IN ('seed','custom','verified','legacy','local')),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    source_record_version INTEGER NOT NULL CHECK (source_record_version > 0)
);

CREATE TABLE body_metric (
    id TEXT PRIMARY KEY,
    weight_kg REAL NOT NULL CHECK (weight_kg BETWEEN 20 AND 500),
    body_fat_pct REAL CHECK (body_fat_pct BETWEEN 0 AND 100),
    waist_cm REAL CHECK (waist_cm > 0),
    recorded_at_utc TEXT NOT NULL,
    source_record_version INTEGER NOT NULL CHECK (source_record_version > 0)
);

CREATE TABLE meal_log (
    id TEXT PRIMARY KEY,
    local_date TEXT NOT NULL,
    meal_number INTEGER NOT NULL CHECK (meal_number > 0),
    created_at_utc TEXT NOT NULL,
    source_record_version INTEGER NOT NULL CHECK (source_record_version > 0),
    UNIQUE(local_date, meal_number, id)
);

CREATE TABLE meal_entry (
    meal_id TEXT NOT NULL REFERENCES meal_log(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (position >= 0),
    food_id TEXT NOT NULL REFERENCES food_item(id),
    grams REAL NOT NULL CHECK (grams > 0),
    PRIMARY KEY(meal_id, position)
);

CREATE TABLE pantry_item (
    id TEXT PRIMARY KEY,
    food_id TEXT NOT NULL REFERENCES food_item(id),
    quantity_grams REAL NOT NULL CHECK (quantity_grams > 0),
    expires_on TEXT,
    location TEXT NOT NULL CHECK (length(trim(location)) BETWEEN 1 AND 120),
    source_record_version INTEGER NOT NULL CHECK (source_record_version > 0)
);

CREATE TABLE pantry_consumption_key (
    idempotency_key TEXT PRIMARY KEY,
    source_record_version INTEGER NOT NULL CHECK (source_record_version > 0)
);
