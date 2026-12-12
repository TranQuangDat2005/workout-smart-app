CREATE TABLE assistant_threads (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
    provider_id TEXT REFERENCES llm_providers(id) ON DELETE SET NULL,
    model_id TEXT CHECK(model_id IS NULL OR length(model_id) BETWEEN 1 AND 200),
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
    created_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_assistant_threads_active_updated
ON assistant_threads(archived, updated_at_utc DESC);

CREATE TABLE assistant_messages (
    id TEXT PRIMARY KEY,
    thread_id TEXT NOT NULL REFERENCES assistant_threads(id) ON DELETE CASCADE,
    sequence INTEGER NOT NULL CHECK(sequence > 0),
    role TEXT NOT NULL CHECK(role IN ('user','assistant')),
    content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 65536),
    created_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(thread_id, sequence)
);

CREATE INDEX idx_assistant_messages_thread_sequence
ON assistant_messages(thread_id, sequence);
