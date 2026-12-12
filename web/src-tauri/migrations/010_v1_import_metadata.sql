CREATE TABLE import_run (
    id TEXT PRIMARY KEY,
    bundle_checksum TEXT NOT NULL UNIQUE CHECK (length(bundle_checksum) = 64),
    source_fingerprint TEXT NOT NULL CHECK (length(source_fingerprint) = 64),
    bundle_version INTEGER NOT NULL CHECK (bundle_version = 1),
    selected_legacy_user_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('applying','partial','succeeded','failed','cancelled')),
    backup_path TEXT NOT NULL,
    started_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at_utc TEXT,
    report_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE import_domain_run (
    import_run_id TEXT NOT NULL REFERENCES import_run(id) ON DELETE CASCADE,
    domain TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending','imported','skipped','failed')),
    expected_count INTEGER NOT NULL DEFAULT 0 CHECK (expected_count >= 0),
    imported_count INTEGER NOT NULL DEFAULT 0 CHECK (imported_count >= 0),
    skipped_count INTEGER NOT NULL DEFAULT 0 CHECK (skipped_count >= 0),
    failed_count INTEGER NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
    error_code TEXT,
    PRIMARY KEY(import_run_id, domain)
);

CREATE TABLE legacy_id_map (
    source_fingerprint TEXT NOT NULL CHECK (length(source_fingerprint) = 64),
    entity_type TEXT NOT NULL,
    legacy_id TEXT NOT NULL,
    target_id TEXT NOT NULL,
    import_run_id TEXT NOT NULL REFERENCES import_run(id),
    created_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(source_fingerprint, entity_type, legacy_id),
    UNIQUE(source_fingerprint, entity_type, target_id)
);
