# Plan 029 — V1 exporter/importer

## 1. Components

### Standalone V1 exporter

Java 17 CLI riêng dưới `backend/v1-exporter/`; dùng JDBC read-only, không bootstrap Spring application. Nó stream approved tables thành JSONL, build manifest/checksum và tạo ZIP bundle atomic.

### Native V2 importer

Rust/Tauri đọc bundle, validate/preflight, yêu cầu profile selection, tạo SQLite backup, apply theo dependency graph và trả typed report. React chỉ chọn file/profile, render dry-run/report và gửi explicit confirm.

## 2. Dependency order

1. Chốt bundle/mapping/limits và checksum baseline V1 migrations.
2. Hoàn thiện native target SQLite schemas/repositories cho domain cần import.
3. Implement exporter + PostgreSQL fixtures.
4. Implement safe bundle reader/checksum/preflight.
5. Implement profile selection + deterministic UUID mapping.
6. Implement SQLite backup/verify.
7. Apply profile → exercise → plan → session → nutrition → stats.
8. Integrate sync outbox nếu sync enabled.
9. Reconciliation/report/retry/crash tests.
10. Real V1 PostgreSQL acceptance khi external access có sẵn.

## 3. Bundle choices

- Container ZIP, entries UTF-8 JSON/JSONL; no executable content.
- `manifest.json` theo schema v1.
- One JSONL file per entity type để stream và giới hạn memory.
- Decimal serialize string canonical, timestamp ISO-8601 có offset/UTC.
- Manifest SHA-256/bytes/count cho từng entry.
- Media optional dưới `media/`, chỉ referenced bởi manifest.

## 4. Apply order

1. `import_run` + selected source profile.
2. Profile và profile history.
3. Body metrics.
4. Exercise references/custom exercises/media metadata.
5. Workout templates/days/exercises/target sets.
6. Session/exercise snapshots/completed sets.
7. Food snapshots/meal logs/entries.
8. Recompute summaries/statistics.
9. Foreign key/count/duplicate reconciliation.

Mỗi group transaction riêng để report partial failure đúng ADR; không tiếp tục group phụ thuộc nếu parent group failed.

## 5. Code files dự kiến

- `backend/v1-exporter/pom.xml`
- `backend/v1-exporter/src/main/java/com/workoutsmart/exporter/{V1Exporter,SourcePreflight,Queries,BundleWriter,Manifest}.java`
- `backend/v1-exporter/src/test/...`
- `web/src-tauri/src/import/{mod.rs,bundle.rs,preflight.rs,mapping.rs,backup.rs,apply.rs,report.rs}`
- `web/src/desktop/import.ts`
- `web/src/features/settings/V1ImportWorkspace.tsx`
- Append-only import metadata migration sau target domain schemas.

## 6. Dependencies dự kiến

Exporter: PostgreSQL JDBC, Jackson Databind, JUnit 5, Testcontainers PostgreSQL; Java `MessageDigest` và `ZipOutputStream` cho SHA-256/ZIP.

Importer: `rusqlite` feature `backup`, `zip`, `sha2`, `hex`, `serde_path_to_error`, `thiserror`, `uuid`, `tempfile`.

## 7. Rollback/recovery

- Backup verify trước mutation.
- Import run/domain statuses persist để retry idempotent.
- Restore backup là explicit User action; importer không tự overwrite DB đang chạy.
- Source/bundle không bị sửa hoặc xóa.
- Import không xóa V1 artifacts.
