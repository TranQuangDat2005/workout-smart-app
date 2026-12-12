# Plan 021 — D1 desktop local-first

## Architecture

React renders onboarding/Home/Settings and calls `src/desktop/profile.ts`. Bridge ưu tiên Tauri global IPC. Trong giai đoạn web-first, khi không có Tauri runtime, bridge dùng localStorage cho profile/history để phát triển UI offline mà không gọi backend V1. Rust `AppState` vẫn là persistence canonical của desktop.

## SQLite schema

- `schema_migrations(version INTEGER PRIMARY KEY, name TEXT, applied_at TEXT)`.
- `app_metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL)`.
- `personal_profile(id INTEGER PRIMARY KEY CHECK id=1, ... , created_at, updated_at)`.
- `profile_history(id TEXT PRIMARY KEY, profile_id=1, snapshot_json, recorded_at)`.

Migration `001_profile.sql` remains immutable. Rust exposes an ordered append-only registry whose entries embed one SQL module per version; `002_profile_calorie_strategy.sql` adds `calorie_strategy` and `custom_calorie_adjustment`. The runner records each applied version in the same transaction as all pending migrations, rejects a non-increasing registry, and leaves the database retryable after failure. Connection enables foreign keys, busy timeout and WAL.

## IPC contracts

- `get_profile() -> PersonalProfile | null`.
- `save_profile(input: ProfileInput) -> PersonalProfile`.
- Error `{ code, message }` serialized consistently; UI never receives raw SQL/path details.

## Threat/error model

Untrusted IPC input is validated in Rust. DB errors are redacted. No network, credential or arbitrary file capability in D1. CSP is explicit. Browser preview cannot mutate data.

## Test matrix

Fresh DB; ordered migration rerun; migration failure then retry; upgrade from `001` without data loss; all validation boundaries including calorie strategy/adjustment; serde round-trip; valid save/get; update adds inspectable history; invalid save does not mutate; forced history-write failure rolls back profile update; SQLite setup/write failure; React loading/onboarding/home/retry; offline operation.

## Gate C decision

D1 uses `rusqlite` with bundled SQLite behind repository functions. This choice is internal and may be replaced without changing IPC. Blocking DB work is serialized for D1's small local workload; later slices must measure before adding a pool.
