# Feature 029 — V1 bundle export/import

**UC:** UC-35
**Gate:** C — bundle contract, mapping, backup/apply/report và threat model
**Status:** GATE C APPROVED — Gate D/E đang triển khai; acceptance PostgreSQL/media thật còn external blocker
**ADR:** `docs/ADR/0004-v1-data-import.md`

## 1. Mục tiêu

Cho phép User chủ động xuất dữ liệu domain được hỗ trợ từ PostgreSQL V1 bằng exporter read-only thành bundle versioned, sau đó preflight/chọn đúng một legacy profile/backup/import vào SQLite V2. Không chạy backend V1 khi app V2 khởi động, không đọc `.env`, không import auth/social/admin và không sửa 19 Flyway migrations V1.

## 2. Phạm vi

### Import

- Profile/body metrics.
- Exercise references, custom exercises và media manifest/checksum.
- Workout plans/days/exercises/targets.
- Workout sessions, snapshot exercises và completed sets.
- Food items, meal logs/entries/snapshots; derived summaries/statistics được recompute.
- Calorie goal/custom offset khi mapping V2 xác định và hợp lệ.

### Không import

- Email/password hash, OTP, refresh/JWT token, account status/role.
- Friendship, leaderboard, challenge, feed/post/comment/like.
- Admin audit/content moderation state.
- Provider/sync secret hoặc V1 environment/config.
- Campaign active tự động; legacy plan chỉ thành template nguồn legacy.

## 3. Yêu cầu EARS — exporter

- **FR-029-001** WHEN User chạy exporter V1 explicit, THE exporter PHẢI nhận JDBC URL/username explicit và đọc password từ interactive console hoặc secure input, KHÔNG đọc `.env` và KHÔNG ghi password vào args/log/bundle.
- **FR-029-002** WHEN kết nối PostgreSQL, THE exporter PHẢI mở transaction/read-only session và KHÔNG chạy Flyway, DDL, DML hoặc backend service.
- **FR-029-003** WHEN preflight source, THE exporter PHẢI xác minh PostgreSQL/schema/Flyway version được hỗ trợ và dừng trước export nếu schema không tương thích.
- **FR-029-004** WHEN source có 0, 1 hoặc nhiều user, THE exporter PHẢI ghi candidate profile metadata tối thiểu và counts tách theo legacy user; KHÔNG tự merge.
- **FR-029-005** WHEN ghi bundle, THE exporter PHẢI tạo manifest versioned, source fingerprint, file counts, byte sizes và SHA-256 cho từng data/media entry.
- **FR-029-006** WHEN export domain rows, THE exporter PHẢI giữ legacy ID/FK, decimal chính xác, UTC timestamp và timezone/local-date provenance khi có; field thiếu PHẢI là `null`/`unknown`, không suy đoán.
- **FR-029-007** WHEN gặp bảng auth/social/admin, THE exporter PHẢI chỉ ghi safe excluded counts cần cho report và KHÔNG serialize row/content/credential.
- **FR-029-008** WHEN export media, THE exporter PHẢI chỉ nhận media root do User chọn explicit, canonicalize path, reject traversal/symlink escape và ghi manifest/checksum; missing media là warning typed.
- **FR-029-009** WHEN bundle hoàn tất, THE exporter PHẢI write temp, flush và atomic rename; bundle lỗi/partial KHÔNG được báo thành công.

## 4. Yêu cầu EARS — importer

- **FR-029-010** WHEN User chọn bundle, THE importer PHẢI validate container limits/path safety, manifest schema/version và toàn bộ checksum trước bất kỳ SQLite mutation nào.
- **FR-029-011** WHEN source fingerprint/checksum đã có import run thành công, THE importer PHẢI báo already imported và không tạo duplicate.
- **FR-029-012** WHEN bundle có nhiều candidate profile, THE importer PHẢI dừng ở preflight và yêu cầu User chọn đúng một profile; THE importer KHÔNG được tự chọn hoặc merge.
- **FR-029-013** WHEN bundle có một candidate profile, THE importer vẫn PHẢI hiển thị dry-run report và yêu cầu confirm trước apply.
- **FR-029-014** WHEN preflight mapping, THE importer PHẢI validate required target schema, enum/range/FK/count và tạo stable UUID mapping bằng `legacy_id_map`.
- **FR-029-015** WHEN preflight gặp unsupported/unknown field, THE importer PHẢI report explicit; KHÔNG được suy đoán canonical value.
- **FR-029-016** WHEN User confirm apply, THE importer PHẢI tạo SQLite backup bằng SQLite backup API vào app backup directory không nằm trong selected sync folder.
- **FR-029-017** WHEN backup chưa verify thành công, THE importer KHÔNG được bắt đầu apply.
- **FR-029-018** WHEN apply domain, THE importer PHẢI xử lý theo dependency order và dùng transaction cho từng domain group; invariant lỗi PHẢI rollback group đó và không báo full success.
- **FR-029-019** WHEN insert entity, THE importer PHẢI dùng stable UUID từ mapping `(sourceFingerprint, entityType, legacyId)` và KHÔNG giả định legacy ID/profile ID bằng 1.
- **FR-029-020** WHEN import history, THE importer PHẢI giữ snapshot/timestamp/provenance và KHÔNG rewrite history bằng template/nutrition hiện tại.
- **FR-029-021** WHEN import legacy plan, THE importer PHẢI tạo template nguồn legacy và KHÔNG activate Campaign.
- **FR-029-022** WHEN sync được bật và entity thuộc synchronized set, THE importer PHẢI ghi target row và sync outbox trong cùng transaction.
- **FR-029-023** WHEN apply kết thúc, THE importer PHẢI chạy `foreign_key_check`, count reconciliation, duplicate/checksum checks và recompute derived statistics.
- **FR-029-024** WHEN một domain failed/skipped, THE report PHẢI phân biệt imported/skipped/failed/warning và không dùng trạng thái success tổng.
- **FR-029-025** WHEN import bị cancel hoặc crash, THE hệ thống PHẢI giữ import run recoverable/idempotent; retry không duplicate và backup path vẫn được report nếu đã tạo.
- **FR-029-026** WHEN report/log được tạo, THE hệ thống KHÔNG được chứa password hash, token, secret, JDBC password hoặc auth/social row content.

## 5. Invariant

1. V2 fresh install không dò PostgreSQL, không đọc `.env`, không tự start/export/import.
2. 19 file `backend/src/main/resources/db/migration/V1..V19` immutable.
3. Một import run chỉ có một selected legacy profile.
4. Bundle checksum sai không thay đổi SQLite.
5. Reimport cùng source/bundle không duplicate.
6. Derived statistics được recompute từ imported canonical history.
7. Backup nằm local, không tự copy vào selected OneDrive sync folder.

## 6. Acceptance Gate D/E

### Tự động bằng fixture/container

- Export fixtures 0/1/multi-user; import golden bundles và verify counts/FK/mapping/idempotency.
- Corrupt checksum, unsupported version, zip-slip/symlink/bomb, duplicate entry và partial bundle không đổi DB.
- Auth/social/admin marker không xuất hiện trong bundle/report.
- Verify checksums của 19 Flyway migration files không đổi.

### Blocker acceptance thật

- Export/import PostgreSQL V1 thật là **BLOCKED_EXTERNAL_REAL_POSTGRESQL** nếu chưa có read-only JDBC endpoint, credential do User cung cấp, schema V1 hợp lệ và dữ liệu được phép xử lý.
- Media acceptance thật là **BLOCKED_EXTERNAL_MEDIA_SOURCE** nếu chưa có media root/source representative được User chọn.
- Testcontainers có thể cần Docker/network để pull PostgreSQL image; nếu thiếu phải báo **BLOCKED_ENVIRONMENT**, không thay bằng tuyên bố acceptance real DB.

## 7. Tài liệu liên quan

- `plan.md`
- `data-model.md`
- `contracts/bundle-manifest.schema.json`
- `contracts/bundle-layout.md`
- `threat-model.md`
- `tasks.md`
