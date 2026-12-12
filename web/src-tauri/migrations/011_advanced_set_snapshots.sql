CREATE TABLE planned_exercise_set_target (
    template_id TEXT NOT NULL,
    weekday INTEGER NOT NULL,
    exercise_position INTEGER NOT NULL,
    set_number INTEGER NOT NULL CHECK (set_number > 0),
    target_reps INTEGER CHECK (target_reps > 0),
    target_duration_seconds INTEGER CHECK (target_duration_seconds > 0),
    target_weight_kg REAL CHECK (target_weight_kg >= 0),
    set_type TEXT NOT NULL CHECK (set_type IN ('normal','warm_up','drop_set')),
    PRIMARY KEY(template_id,weekday,exercise_position,set_number),
    FOREIGN KEY(template_id,weekday,exercise_position) REFERENCES planned_exercise(template_id,weekday,position) ON DELETE CASCADE,
    CHECK ((target_reps IS NOT NULL) <> (target_duration_seconds IS NOT NULL))
);

CREATE TABLE session_exercise_set_target (
    session_id TEXT NOT NULL,
    exercise_position INTEGER NOT NULL,
    set_number INTEGER NOT NULL CHECK (set_number > 0),
    target_reps INTEGER CHECK (target_reps > 0),
    target_duration_seconds INTEGER CHECK (target_duration_seconds > 0),
    target_weight_kg REAL CHECK (target_weight_kg >= 0),
    set_type TEXT NOT NULL CHECK (set_type IN ('normal','warm_up','drop_set')),
    PRIMARY KEY(session_id,exercise_position,set_number),
    FOREIGN KEY(session_id,exercise_position) REFERENCES session_exercise_snapshot(session_id,position) ON DELETE CASCADE,
    CHECK ((target_reps IS NOT NULL) <> (target_duration_seconds IS NOT NULL))
);

ALTER TABLE completed_set ADD COLUMN set_type TEXT NOT NULL DEFAULT 'normal' CHECK (set_type IN ('normal','warm_up','drop_set'));
