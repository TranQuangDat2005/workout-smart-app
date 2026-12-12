# Plan 031 — Projection-first relational migration

1. Thêm migration `006_domain_relational_projection.sql` và registry entry.
2. Thêm Rust module parse/validate/project cho schedule, workouts, nutrition và pantry.
3. Gọi projection trong transaction hiện có của `documents::save` trước sync outbox.
4. Sau migration/open, rebuild projection từ `app_document` trong transaction ngắn.
5. Bổ sung tests fresh/rerun, rollback, snapshot và reopen.
6. Sau slice này mới triển khai typed CRUD/custom exercise và V1 Apply trên relational schema.

Không xóa `app_document` hoặc browser cache trong slice này. Import V1 không được ghi trực tiếp vào projection nếu chưa đồng thời tạo aggregate tương thích.
