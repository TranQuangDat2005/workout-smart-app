# ADR 0004 — Bảo toàn và nhập dữ liệu V1 vào SQLite V2

**Ngày:** 2026-11-21  
**Trạng thái:** RETIRED bởi Feature 032 ngày 2026-11-22; giữ làm lịch sử, không còn implementation/runtime acceptance

## Bối cảnh

Repository có Spring Boot V1, PostgreSQL schema và 19 Flyway migrations từ V1 đến V19. V2 dùng SQLite và loại auth/social/admin khỏi runtime, nhưng phải bảo toàn lịch sử workout, nutrition, body metrics, custom exercises và media hợp lệ. Không được sửa hoặc xóa migration cũ.

## Quyết định

1. `backend/src/main/resources/db/migration/V1..V19` là lịch sử immutable. SQLite dùng namespace migration riêng trong `web/src-tauri/migrations/`; version của hai hệ không liên hệ với nhau.
2. Fresh install không tự dò PostgreSQL, không đọc `.env` và không khởi chạy backend V1.
3. Import là hành động explicit của User qua bundle export versioned. Exporter V1 đọc database ở chế độ read-only và tạo manifest, schema version, counts, checksums cùng dữ liệu domain được hỗ trợ.
4. Nếu nguồn có nhiều user, importer dừng ở preflight và yêu cầu chọn đúng một hồ sơ. Không tự gộp dữ liệu.
5. Import các nhóm: profile/body metrics, exercise library references, custom exercises/media manifest, workout plans/sessions/sets, foods/meals/summaries và personal statistics có thể tính lại. Không import password/OTP/token, friendship/leaderboard/challenge/feed, audit admin hoặc provider secret.
6. ID đích là stable UUID. Bảng `legacy_id_map(source_fingerprint, entity_type, legacy_id, target_id)` giữ ánh xạ; không giả định legacy ID bằng 1.
7. Mỗi import có `import_run` và source checksum. Chạy lại cùng bundle là idempotent; bundle đã import không tạo bản ghi trùng.
8. Trước khi apply, importer tạo backup SQLite bằng SQLite backup API, chạy dry-run validation và hiển thị report. Apply chạy transaction theo domain dependency; lỗi invariant rollback domain đó và không báo thành công toàn phần.
9. Không sửa lịch sử do dữ liệu mới thiếu. Session/meal giữ timestamp UTC, local date và timezone provenance khi nguồn có; trường thiếu được đánh dấu `unknown`, không suy đoán.
10. Sau import, hệ thống chạy referential checks, count reconciliation, checksum, duplicate checks và recompute derived stats. User nhận report imported/skipped/failed và đường dẫn backup.

## Mapping tối thiểu

| V1 | V2 | Quy tắc |
| --- | --- | --- |
| `users` | `personal_profile` + history | Chỉ profile được chọn; bỏ credential/account status |
| `body_metrics` | body metric history | Giữ thời điểm và số đo |
| workout plan tables | templates/campaign source | Import thành template legacy, không tự tạo Campaign active |
| workout sessions/sets | session snapshot/history | Giữ dữ liệu thực tế; đánh dấu field thiếu |
| exercises/custom exercises | exercise library | Giữ source và media checksum |
| food/meal tables | nutrition history | Giữ snapshot nutrition và retention provenance |
| auth/social/admin tables | không import | Chỉ thống kê trong report |

## Hệ quả

- Importer không thuộc D1; Gate C phải viết contract bundle và mapping chi tiết trước khi implement.
- Xóa các artifact legacy chỉ có thể là thay đổi riêng sau backup, review và yêu cầu explicit.
- Acceptance “upgrade” cần fixture PostgreSQL/export bundle đại diện cho 0, 1 và nhiều user.

## Acceptance evidence bắt buộc ở Gate D/E

- Fresh V2 không phụ thuộc V1.
- Import một user bảo toàn counts và quan hệ workout/nutrition.
- Nguồn nhiều user không bị merge tự động.
- Import lặp không duplicate; bundle hỏng/checksum sai không đổi database.
- 19 Flyway migration V1 vẫn nguyên vẹn.
