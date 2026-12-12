# Data model 034

## `assistant_threads`

- `id TEXT PRIMARY KEY`: UUID do Rust tạo.
- `title TEXT NOT NULL`: 1..120 ký tự sau trim.
- `provider_id TEXT NULL`: provider gần nhất; `ON DELETE SET NULL`.
- `model_id TEXT NULL`: model gần nhất, không chứa secret.
- `archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1))`.
- `created_at_utc`, `updated_at_utc`: UTC do SQLite.

## `assistant_messages`

- `id TEXT PRIMARY KEY`: UUID do Rust tạo.
- `thread_id TEXT NOT NULL REFERENCES assistant_threads(id) ON DELETE CASCADE`.
- `sequence INTEGER NOT NULL CHECK(sequence > 0)`; unique theo thread.
- `role TEXT NOT NULL CHECK(role IN ('user','assistant'))`.
- `content TEXT NOT NULL`: normalized text, 1..65536 bytes.
- `created_at_utc`: UTC do SQLite.

Không lưu request body, response body, credential, system prompt hoặc stream chunk.
