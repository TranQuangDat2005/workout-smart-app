ALTER TABLE food_item ADD COLUMN verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0,1));
ALTER TABLE food_item ADD COLUMN allergens_json TEXT;
ALTER TABLE food_item ADD COLUMN dietary_tags_json TEXT;
ALTER TABLE food_item ADD COLUMN conversions_json TEXT;
ALTER TABLE food_item ADD COLUMN archived_at TEXT;

ALTER TABLE meal_log ADD COLUMN status TEXT NOT NULL DEFAULT 'eaten' CHECK (status IN ('planned','eaten'));
ALTER TABLE meal_log ADD COLUMN plan_id TEXT;
ALTER TABLE meal_log ADD COLUMN eaten_at_utc TEXT;
ALTER TABLE meal_log ADD COLUMN nutrition_snapshot_json TEXT;

CREATE TABLE nutrition_policy (
    singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
    allergens_json TEXT NOT NULL,
    diet TEXT NOT NULL CHECK (diet IN ('omnivore','vegetarian','vegan')),
    source_record_version INTEGER NOT NULL CHECK (source_record_version > 0)
);

CREATE TABLE pantry_meal_plan (
    id TEXT PRIMARY KEY,
    start_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('planned','partially_eaten','completed')),
    days_json TEXT NOT NULL,
    source_record_version INTEGER NOT NULL CHECK (source_record_version > 0)
);
