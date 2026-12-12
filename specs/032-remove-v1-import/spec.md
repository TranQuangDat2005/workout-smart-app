# Feature 032 — Loại bỏ V1 import khỏi sản phẩm

**Ngày:** 2026-11-22  
**Gate:** C → D/E  
**Status:** APPROVED

## Mục tiêu

WorkoutSmartApp V2 chỉ còn sản phẩm desktop local-first Tauri/Rust/SQLite. Không cung cấp exporter, picker, preflight, backup hay apply dữ liệu Spring Boot/PostgreSQL V1.

## Yêu cầu EARS

- **FR-032-001** WHEN User mở Settings, THE ứng dụng KHÔNG ĐƯỢC hiển thị chức năng import V1 hoặc thông báo yêu cầu desktop cho import V1.
- **FR-032-002** WHEN Tauri khởi động, THE native command registry KHÔNG ĐƯỢC đăng ký command picker/preflight/backup/apply/cancel V1.
- **FR-032-003** WHEN build release, THE Rust binary KHÔNG ĐƯỢC compile module `v1_import` và bundle KHÔNG ĐƯỢC chứa Java exporter/Spring Boot runtime.
- **FR-032-004** WHEN mở database đã chạy migration 010, THE migration registry PHẢI giữ version 010 bất biến để không làm hỏng upgrade path; bảng metadata cũ có thể tồn tại nhưng không còn executable feature.
- **FR-032-005** WHEN browser E2E kiểm Settings, THE suite PHẢI xác nhận sync vẫn khả dụng và nội dung V1 import không xuất hiện.
- **FR-032-006** WHEN phát hành artifact mới, THE installer PHẢI tăng version lên `2.1.0`, được build/test lại và thay thế artifact 2.0.0 cũ bằng checksum mới.

## Ngoài phạm vi

- Không sửa hoặc xóa 19 Flyway migration V1 đã khóa checksum.
- Không tự chuyển sang backend .NET hoặc khôi phục Spring Boot runtime.
- Không xóa dữ liệu SQLite cũ; chỉ loại executable feature.

## Acceptance

- `rg` không còn reference runtime/UI đến `v1_import`, `V1ImportWorkspace`, `v1Import` hoặc Tauri V1 commands.
- Rust fmt/test/clippy và frontend Jest/lint/build/E2E PASS.
- Tauri NSIS build PASS; artifact/hash mới được ghi nhật ký.
