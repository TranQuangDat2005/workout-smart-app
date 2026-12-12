ALTER TABLE sync_entity_heads ADD COLUMN winner_sequence INTEGER NOT NULL DEFAULT 0 CHECK (winner_sequence >= 0);

CREATE TABLE sync_device_ack (
    observer_device_id TEXT NOT NULL,
    source_device_id TEXT NOT NULL,
    contiguous_sequence INTEGER NOT NULL CHECK (contiguous_sequence >= 0),
    updated_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(observer_device_id, source_device_id)
);

CREATE TABLE sync_local_ack_state (
    source_device_id TEXT PRIMARY KEY,
    observed_domain_sequence INTEGER NOT NULL DEFAULT 0 CHECK (observed_domain_sequence >= 0),
    advertised_domain_sequence INTEGER NOT NULL DEFAULT 0 CHECK (advertised_domain_sequence >= 0)
);
