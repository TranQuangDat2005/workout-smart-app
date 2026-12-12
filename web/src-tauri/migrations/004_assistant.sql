ALTER TABLE personal_profile ADD COLUMN record_version INTEGER NOT NULL DEFAULT 1;

CREATE TABLE assistant_provider_settings (
    provider_id TEXT PRIMARY KEY CHECK(provider_id = 'openai'),
    enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0, 1)),
    model_id TEXT NOT NULL,
    contract_version INTEGER NOT NULL DEFAULT 1 CHECK(contract_version = 1),
    last_success_at_utc TEXT,
    last_error_code TEXT,
    created_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO assistant_provider_settings(provider_id, enabled, model_id)
VALUES('openai', 0, 'gpt-5-mini');

CREATE TABLE assistant_proposals (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK(kind = 'calorie_adjustment'),
    contract_version INTEGER NOT NULL CHECK(contract_version = 1),
    status TEXT NOT NULL CHECK(status IN ('pending', 'confirmed', 'rejected', 'expired', 'conflicted')),
    input_hash TEXT NOT NULL,
    base_record_version INTEGER NOT NULL,
    proposal_json TEXT NOT NULL,
    policy_json TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    expires_at_utc TEXT NOT NULL,
    created_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at_utc TEXT
);

CREATE INDEX idx_assistant_proposals_status_expiry
ON assistant_proposals(status, expires_at_utc);
