ALTER TABLE exercise ADD COLUMN archived_at TEXT;
ALTER TABLE exercise ADD COLUMN media_id TEXT;

CREATE TABLE exercise_media (
    id TEXT PRIMARY KEY,
    sha256 TEXT NOT NULL UNIQUE CHECK (length(sha256) = 64),
    managed_relative_path TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp','image/gif','video/mp4')),
    byte_size INTEGER NOT NULL CHECK (byte_size BETWEEN 1 AND 26214400),
    created_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
