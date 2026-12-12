# Review Gate C — Feature 029 V1 export/import

**Ngày review:** 2026-11-22  
**Kết luận:** APPROVED  
**Ambiguity blocking:** 0

## Quyết định đã chốt

1. Bundle contract dùng manifest versioned, JSON domain documents, giới hạn container/path/size/count và SHA-256 trước mọi mutation SQLite.
2. Exporter chỉ dùng allowlist domain. Bộ lọc forbidden key đệ quy là lớp phòng vệ cuối, loại auth, role, account status, password/hash, OTP, token, secret, credential và JDBC password khỏi bundle.
3. Mỗi import run chọn đúng một legacy profile. Với bundle nhiều profile, preflight bắt buộc User chọn; không tự merge hoặc mặc định ID bằng `1`.
4. ID đích là UUID ổn định từ `(source fingerprint, entity type, legacy ID)` và được lưu trong `legacy_id_map`; retry cùng nguồn không tạo duplicate.
5. Import dùng các document tổng hợp có relational projection thay cho phụ thuộc trực tiếp vào layout bảng V1. Các batch domain vẫn giữ thứ tự dependency, transaction, snapshot/provenance và sync outbox cùng mutation.
6. Apply chỉ bắt đầu sau khi SQLite backup API hoàn tất, backup verify được và dung lượng trống đạt ngưỡng `2 × database size + 16 MiB`. Bản phát hành Windows dùng API dung lượng đĩa của hệ điều hành.
7. Trạng thái run gồm applying/succeeded/partial/cancelled/failed. Crash abrupt giữ run recoverable; cancel/fault được ghi nhận; retry dùng cùng mapping và upsert để không nhân đôi dữ liệu.
8. Report phân biệt imported/skipped/failed/warning, lưu backup path nếu đã tạo và không chứa credential hoặc nội dung auth/social/admin.

## Threat-test mapping được duyệt

- ZIP slip, absolute path, duplicate entry, checksum/version sai, giới hạn entry/byte/depth và bundle partial được chặn trong preflight trước mutation.
- Multi-user selection, stable UUID, idempotency, backup failure/low disk, crash/cancel boundaries và forbidden marker có automated tests.
- Baseline 19 Flyway migrations được khóa bằng SHA-256 reproducible scan; không migration V1 nào được sửa.

## External acceptance còn mở

- `T029-04`/`T029-06`: Docker PostgreSQL fixture đã PASS với đủ V1–V19, role read-only và 0/1/multi-user. Testcontainers Java không nhận named pipe trên Docker Desktop hiện tại nên harness dùng container do PowerShell quản lý và luôn cleanup trong `finally`.
- `T029-18`: export/import PostgreSQL V1 thật còn `BLOCKED_EXTERNAL_REAL_POSTGRESQL` cho tới khi User cung cấp endpoint/credential read-only và quyền xử lý dữ liệu.
- `T029-19`: media acceptance thật còn `BLOCKED_EXTERNAL_MEDIA_SOURCE` cho tới khi User chọn media root đại diện.

Các blocker này không làm thay đổi contract hoặc tạo ambiguity Gate C; chúng vẫn là điều kiện acceptance bên ngoài và không được ghi nhận giả thành PASS.
