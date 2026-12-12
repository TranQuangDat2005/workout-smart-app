# Feature 021 — Desktop local-first và hồ sơ cá nhân

**UC:** UC-25  
**Status:** Approved for D1 implementation  
**Date:** 2026-11-21

## User stories

### P1 — First-run onboarding

User mở desktop lần đầu và tạo hồ sơ mà không đăng nhập.

**Acceptance:** database được tạo trong app data; form hợp lệ lưu profile + history; Home xuất hiện sau save; hoạt động khi offline.

### P1 — Reopen and edit

User mở lại app thấy hồ sơ đã lưu, có thể sửa và tạo history snapshot mới.

**Acceptance:** không tạo profile trùng; mỗi successful save thêm đúng một history row; invalid input không đổi database.

### P1 — Recoverable persistence error

Khi SQLite không mở/ghi được, UI hiển thị lỗi rõ ràng và Retry; không báo thành công giả.

## Functional requirements

- **FR-021-001** WHEN app setup, THE hệ thống PHẢI resolve app data path, tạo directory/database và chạy migration theo version.
- **FR-021-002** WHEN chưa có profile, THE hệ thống PHẢI hiển thị onboarding không login.
- **FR-021-003** WHEN gọi `get_profile`, THE Rust core PHẢI trả profile hiện tại hoặc null, không expose database path.
- **FR-021-004** WHEN gọi `save_profile`, THE Rust core PHẢI trim/validate input và UPSERT profile + INSERT history trong cùng transaction.
- **FR-021-005** WHEN migration/app setup thất bại, THE hệ thống PHẢI trả typed error và cho phép Retry.
- **FR-021-006** WHEN migration chạy lại, THE hệ thống PHẢI không mất profile/history.
- **FR-021-007** WHERE không có Tauri runtime trong giai đoạn web-first, THE web preview PHẢI dùng browser local storage cho profile/history và KHÔNG gọi backend V1; dữ liệu này không chứa secret và không được coi là SQLite acceptance evidence.
- **FR-021-008** WHERE offline, THE hệ thống PHẢI cho phép get/save profile.
- **FR-021-009** WHEN app setup chạy migration, THE hệ thống PHẢI áp dụng registry migration theo version tăng dần, bỏ qua version đã ghi nhận và rollback toàn bộ lần chạy khi một migration thất bại để lần Retry có thể chạy lại an toàn.
- **FR-021-010** WHEN Rust nhận hoặc trả profile qua IPC, THE hệ thống PHẢI round-trip `calorieStrategy` và `customCalorieAdjustment`; payload cũ thiếu `calorieStrategy` PHẢI mặc định thành `suggested`.
- **FR-021-011** WHEN `calorieStrategy` là `custom`, THE hệ thống PHẢI yêu cầu `customCalorieAdjustment` hữu hạn trong khoảng -1.000 đến 1.000 kcal; WHEN strategy là `suggested`, THE hệ thống PHẢI xóa adjustment trước khi lưu.
- **FR-021-012** WHEN desktop khởi động, THE hệ thống PHẢI hydrate schedule/workout/nutrition/pantry từ SQLite trước khi render workspace; browser storage chỉ là cache/fallback web-first.
- **FR-021-013** WHEN desktop lưu domain document, THE Rust core PHẢI allowlist key, validate schema version/root shape/size và commit document version cùng `sync_outbox` trong một transaction.
- **FR-021-014** WHEN native persistence thất bại, THE UI KHÔNG được cập nhật state thành công hoặc ghi browser cache mới và PHẢI hiển thị lỗi recoverable.
- **FR-021-015** WHEN User lưu thông số bản thân từ cài đặt Dinh dưỡng, THE UI PHẢI gọi `save_profile` với profile đầy đủ, chỉ cập nhật profile đang dùng sau authoritative success và PHẢI giữ nguyên state cũ khi validation/persistence lỗi.

## Validation

- `displayName`: trim, 1–80 Unicode characters.
- `age`: optional integer 10–120.
- `heightCm`: optional decimal 100–250.
- `weightKg`: optional decimal 20–500.
- `goalType`: `maintain`, `weight_loss`, `muscle_gain`, `endurance`.
- `sex`: optional `male`, `female`.
- `activityLevel`: optional `sedentary`, `light`, `moderate`, `active`, `very_active`.
- `calorieStrategy`: optional for backward-compatible IPC input; defaults to `suggested`; accepted values are `suggested`, `custom`.
- `customCalorieAdjustment`: required and finite from -1000 to 1000 when strategy is `custom`; normalized to null/omitted when strategy is `suggested`.
- `timezone`: non-empty IANA identifier string; D1 stores value, timezone validation library belongs Gate C/D2.

## Acceptance evidence

- TS unit tests: valid/invalid/boundary normalization.
- Rust tests: fresh ordered migration, migration failure + Retry, rerun, legacy `001` upgrade, calorie field serde round-trip, save/get, history snapshot content/count, validation parity, domain document/outbox atomicity và transaction rollback.
- React tests: onboarding, save success, error + retry.
- Commands: Jest, lint, TypeScript/Vite build, cargo fmt/test/clippy and Tauri build.
