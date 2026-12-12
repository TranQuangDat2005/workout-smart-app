# Feature 031 — Native relational domain persistence

**Gate:** C → D
**Status:** Gate C approved for projection-first migration
**Related UC:** UC-26 đến UC-32
**Date:** 2026-11-21

## 1. Mục tiêu

Đưa schedule, exercise, workout history, nutrition và pantry vào SQLite relational tables mà không làm mất dữ liệu app-document hiện có. Trong giai đoạn chuyển tiếp, `app_document` là aggregate compatibility boundary cho React; normalized tables là transactional projection phục vụ import, sync theo entity, query và chuyển đổi repository typed sau này.

## 2. Yêu cầu EARS

- **FR-031-001** WHEN migration 006 chạy trên database mới hoặc cũ, THE hệ thống PHẢI tạo relational schema append-only và không sửa migration 001–005.
- **FR-031-002** WHEN save một document hợp lệ, THE hệ thống PHẢI cập nhật aggregate document, normalized projection và sync outbox trong cùng SQLite transaction.
- **FR-031-003** IF projection validation hoặc foreign key thất bại, THEN THE hệ thống PHẢI rollback document, projection và outbox.
- **FR-031-004** WHEN mở database đã có app document trước migration 006, THE hệ thống PHẢI rebuild projection idempotent từ aggregate hiện có.
- **FR-031-005** WHEN project schedule, THE hệ thống PHẢI giữ exercise ID, measure type, weekly targets, exceptions và Campaign snapshot/status/queue metadata.
- **FR-031-006** WHEN project workout, THE hệ thống PHẢI giữ session snapshot, actual sets, reps hoặc duration, weight, RPE, RIR, pain và timestamps.
- **FR-031-007** WHEN project nutrition, THE hệ thống PHẢI giữ food per-100g, body metrics, meal identity/date/order và entries theo gram.
- **FR-031-008** WHEN project pantry, THE hệ thống PHẢI giữ lot/item quantity, expiration/location và consumed idempotency keys.
- **FR-031-009** WHEN document chứa ID trùng, FK thiếu, measure type mâu thuẫn hoặc giá trị ngoài biên, THE hệ thống PHẢI trả typed validation error và không mutation.
- **FR-031-010** WHEN rebuild projection chạy lại, THE hệ thống PHẢI cho kết quả giống nhau và không tạo duplicate.

## 3. Invariant

1. Migration SQLite append-only và foreign keys luôn bật.
2. Session snapshot/history không bị rewrite từ template hiện tại.
3. Nutrition canonical không được suy đoán khi field thiếu.
4. Projection replace theo từng aggregate document nhưng transaction với document/outbox là all-or-nothing.
5. Không xóa aggregate compatibility boundary cho tới khi mọi UI adapter dùng typed repository và có migration evidence.

## 4. Acceptance

- Fresh/rerun/upgrade migration tests.
- Projection tests cho cả bốn document.
- Rollback test khi JSON hợp shape nhưng domain invalid.
- Reopen/rebuild idempotency test.
- Rust fmt/test/clippy pass; coverage module mới tối thiểu 80% trước khi đóng slice.
