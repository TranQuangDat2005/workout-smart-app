CREATE TABLE sync_devices (
    device_id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','retired')),
    created_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    retired_at_utc TEXT,
    last_seen_hlc_physical_ms INTEGER NOT NULL DEFAULT 0,
    last_seen_hlc_counter INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE sync_clock (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    device_id TEXT NOT NULL REFERENCES sync_devices(device_id),
    next_sequence INTEGER NOT NULL DEFAULT 1 CHECK (next_sequence > 0),
    hlc_physical_ms INTEGER NOT NULL DEFAULT 0,
    hlc_counter INTEGER NOT NULL DEFAULT 0,
    updated_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE sync_outbox ADD COLUMN change_set_id TEXT;
ALTER TABLE sync_outbox ADD COLUMN device_id TEXT;
ALTER TABLE sync_outbox ADD COLUMN sequence INTEGER;
ALTER TABLE sync_outbox ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE sync_outbox ADD COLUMN hlc_physical_ms INTEGER;
ALTER TABLE sync_outbox ADD COLUMN hlc_counter INTEGER;
ALTER TABLE sync_outbox ADD COLUMN status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE sync_outbox ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sync_outbox ADD COLUMN last_error_code TEXT;

CREATE UNIQUE INDEX idx_sync_outbox_device_sequence
ON sync_outbox(device_id, sequence)
WHERE device_id IS NOT NULL AND sequence IS NOT NULL;

CREATE TABLE sync_applied_changes (
    change_id TEXT PRIMARY KEY,
    source_device_id TEXT NOT NULL,
    source_sequence INTEGER NOT NULL,
    change_set_id TEXT NOT NULL,
    applied_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    result TEXT NOT NULL CHECK (result IN ('applied','stale')),
    UNIQUE(source_device_id, source_sequence)
);

CREATE TABLE sync_checkpoints (
    source_device_id TEXT PRIMARY KEY,
    contiguous_sequence INTEGER NOT NULL DEFAULT 0,
    updated_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sync_pending_changes (
    change_id TEXT PRIMARY KEY,
    source_device_id TEXT NOT NULL,
    source_sequence INTEGER NOT NULL,
    encrypted_file_reference TEXT NOT NULL,
    dependency_ids_json TEXT NOT NULL DEFAULT '[]',
    reason_code TEXT NOT NULL,
    created_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    retry_at_utc TEXT
);

CREATE TABLE sync_quarantine (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_reference TEXT NOT NULL,
    observed_device_id TEXT,
    observed_sequence INTEGER,
    reason_code TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    created_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at_utc TEXT
);

CREATE TABLE sync_entity_heads (
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    record_version INTEGER NOT NULL,
    hlc_physical_ms INTEGER NOT NULL,
    hlc_counter INTEGER NOT NULL,
    winner_device_id TEXT NOT NULL,
    tombstone INTEGER NOT NULL DEFAULT 0 CHECK (tombstone IN (0,1)),
    deleted_at_utc TEXT,
    PRIMARY KEY(entity_type, entity_id)
);

CREATE TABLE sync_settings (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
    folder_path TEXT,
    key_version INTEGER NOT NULL DEFAULT 1,
    last_success_utc TEXT,
    last_error_code TEXT,
    updated_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO sync_settings(singleton) VALUES(1);
