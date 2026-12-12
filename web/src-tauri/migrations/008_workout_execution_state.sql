ALTER TABLE workout_session ADD COLUMN focused_slot_id TEXT;

CREATE TABLE session_exercise_execution (
    session_id TEXT NOT NULL REFERENCES workout_session(id) ON DELETE CASCADE,
    slot_exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL CHECK (position >= 0),
    effective_exercise_id TEXT NOT NULL,
    skipped INTEGER NOT NULL DEFAULT 0 CHECK (skipped IN (0,1)),
    target_sets INTEGER NOT NULL CHECK (target_sets BETWEEN 1 AND 100),
    target_reps INTEGER CHECK (target_reps > 0),
    target_duration_seconds INTEGER CHECK (target_duration_seconds > 0),
    rest_seconds INTEGER NOT NULL CHECK (rest_seconds BETWEEN 0 AND 3600),
    substituted_at_utc TEXT,
    PRIMARY KEY(session_id, slot_exercise_id),
    UNIQUE(session_id, position),
    CHECK ((target_reps IS NOT NULL) <> (target_duration_seconds IS NOT NULL)),
    CHECK ((effective_exercise_id = slot_exercise_id AND substituted_at_utc IS NULL)
        OR (effective_exercise_id <> slot_exercise_id AND substituted_at_utc IS NOT NULL))
);
