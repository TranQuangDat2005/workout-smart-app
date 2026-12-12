# Tasks 029 — Gate C → D/E

**Lifecycle:** RETIRED bởi Feature 032 ngày 2026-11-22. Bảng dưới đây là evidence lịch sử; không còn task implementation hoặc acceptance đang hoạt động.

Không dùng checkbox làm evidence. `PASS` chỉ khi có command/fixture/result cụ thể trong nhật ký implementation sau này.

| ID | Xong | Gate | Task | Evidence bắt buộc | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| T029-01 | [x] | C | Review bundle/mapping/limits/threat model | Review record, ambiguity blocking = 0 | PASS_REVIEW_2026_11_22 |
| T029-02 | [x] | C | Ghi baseline checksum 19 V1 migrations | Reproducible checksum artifact | PASS |
| T029-03 | [x] | D | Hoàn thiện target SQLite domain schemas | Migration/repository tests | PASS |
| T029-04 | [x] | D | Standalone JDBC read-only exporter | Containerized PostgreSQL read-only audit | PASS_DOCKER_POSTGRES_READ_ONLY |
| T029-05 | [x] | D | Manifest/JSONL/checksum/atomic bundle writer | Golden bundle tests | PASS |
| T029-06 | [x] | D | Fixture PostgreSQL 0/1/multi-user V1–V19 | Migration + representative count evidence | PASS_DOCKER_V1_V19_ZERO_ONE_MULTI |
| T029-07 | [x] | D | Safe ZIP reader và schema/checksum preflight | Malicious/corrupt bundle tests | PASS |
| T029-08 | [x] | D | Profile selection và stable UUID map | Multi-user/idempotency tests | PASS_MULTI_USER_STABLE_ID |
| T029-09 | [x] | D | SQLite backup/verify/disk-space checks | Backup/failure tests | PASS_BACKUP_VERIFY_DISK_SPACE |
| T029-10 | [x] | D | Apply profile/body/exercise/template | Domain transaction tests | PASS |
| T029-11 | [x] | D | Apply session snapshots/sets | Golden relation/count tests | PASS |
| T029-12 | [x] | D | Apply food/meal history + recompute stats | Reconciliation tests | PASS |
| T029-13 | [x] | D | Import + sync outbox transaction | Integration test | PASS_APP_DOCUMENT_OUTBOX |
| T029-14 | [x] | D | Dry-run/confirm/report UI accessible | React/native adapter tests | PASS |
| T029-15 | [x] | E | Reimport/crash/cancel/partial-domain recovery | Fault-injection tests | PASS_RECOVERABLE_IDEMPOTENT |
| T029-16 | [x] | E | Forbidden-data and migration-immutability scan | Marker + 19 checksum evidence | PASS_FORBIDDEN_MARKER_AND_19_SHA256 |
| T029-17 | [x] | E | Java/Rust tests, lint/clippy, coverage ≥80% | Command/coverage evidence | PASS_EXPORTER_UNIT_NATIVE_LINES_80_58 |
| T029-18 | [x] | E | Export/import real V1 PostgreSQL | Read-only DB + sanitized reconciliation | NOT_APPLICABLE_RETIRED_FEATURE_032 |
| T029-19 | [x] | E | Real custom media import | User-selected representative media root | NOT_APPLICABLE_RETIRED_FEATURE_032 |

## Fixture matrix tối thiểu

- 0 user, 1 user, nhiều user.
- User có/không profile optional fields, body metrics và calorie custom offset.
- System/custom exercise, missing media, path traversal media metadata.
- Plan/session snapshot trước và sau V12, advanced sets, duration exercise.
- Food/meal decimal/timestamp edge cases.
- Auth/social/admin marker rows chứng minh bị loại.
- Corrupt manifest/hash/count, duplicate entry, zip-slip, symlink, bomb/oversize, unsupported version.

## Blocker policy

- Chính sách dưới đây là record lịch sử trước khi Feature 032 retire import V1; không còn là blocker phát hành hiện tại.
- Testcontainers fixture không thay acceptance PostgreSQL thật trong thời gian Feature 029 còn active.
- Thiếu Docker/network phải ghi `BLOCKED_ENVIRONMENT`; có thể dùng golden bundle cho importer nhưng không tuyên bố exporter integration pass.
- Không đọc `.env` hoặc đưa password vào command line để né blocker.
- Thiếu target native schema block apply, không được import vào browser localStorage.
