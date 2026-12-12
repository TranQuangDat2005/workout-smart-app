CREATE TABLE app_document (
    key TEXT PRIMARY KEY CHECK (key IN ('schedule', 'workouts', 'nutrition', 'pantry')),
    schema_version INTEGER NOT NULL CHECK (schema_version > 0),
    payload_json TEXT NOT NULL,
    record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version > 0),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sync_outbox (
    change_id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    operation TEXT NOT NULL CHECK (operation IN ('upsert', 'delete')),
    record_version INTEGER NOT NULL CHECK (record_version > 0),
    payload_json TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    published_at TEXT
);

CREATE INDEX idx_sync_outbox_pending
ON sync_outbox(created_at, change_id)
WHERE published_at IS NULL;
