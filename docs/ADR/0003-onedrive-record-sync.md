# ADR 0003 — Đồng bộ OneDrive theo bản ghi

**Ngày:** 2026-11-21  
**Trạng thái:** Accepted cho protocol; adapter Microsoft Graph được deferred

## Bối cảnh

SQLite là nguồn dữ liệu chính trên từng máy. Sao chép file database đang mở qua OneDrive có nguy cơ tạo bản sao xung đột hoặc database không nhất quán. V2 cần sync tùy chọn, offline-first, có mã hóa, replay idempotent và Last-Write-Wins xác định.

## Quyết định

### Transport V2 ban đầu

- Adapter đầu tiên dùng một thư mục OneDrive do User chọn và OneDrive desktop client đồng bộ. Core protocol không phụ thuộc đường dẫn hoặc Microsoft Graph.
- Microsoft Graph là adapter tương lai, chỉ triển khai sau ADR riêng về OAuth/scopes/token lifecycle. Không đưa Graph vào D1–D6.
- Không bao giờ đặt hoặc copy `workoutsmart.db`, WAL hay SHM vào thư mục sync.

### Outbox và change envelope

- Mọi local mutation và bản ghi `sync_outbox` được commit trong cùng SQLite transaction.
- Mỗi change có `change_id` UUID, `device_id`, sequence tăng đơn điệu, schema version, entity type/id, operation (`upsert`/`delete`), record version và Hybrid Logical Clock (HLC).
- Mỗi thiết bị chỉ ghi immutable encrypted envelope vào namespace riêng. File đã publish không sửa tại chỗ; ghi file tạm, flush rồi atomic rename.
- Consumer lưu `applied_changes` theo `change_id` và checkpoint theo device/sequence. Replay cùng envelope không tạo tác dụng lần hai.

### Conflict

- LWW dùng tuple `(hlc_physical_ms, hlc_counter, device_id)`; `device_id` lexical là tie-breaker cuối cùng. Không dùng thời điểm file đến OneDrive.
- Mỗi entity đồng bộ lưu HLC chiến thắng và tombstone. Change cũ hơn bị bỏ qua nhưng vẫn đánh dấu đã xử lý.
- Change có parent chưa tồn tại được giữ pending, không bỏ hoặc tắt foreign key.
- Các invariant nhiều bản ghi như Campaign reorder, session snapshot và pantry consumption đi trong một transactional change set có idempotency key.

### Delete, compaction và thiết bị cũ

- Delete tạo tombstone, không xóa im lặng. Tombstone chỉ được compact sau tối thiểu 180 ngày và khi tất cả thiết bị chưa bị retire đã checkpoint qua change đó.
- User phải retire thiết bị không còn dùng trước khi nó bị loại khỏi điều kiện compact.
- Corrupt/không giải mã được envelope được quarantine và hiển thị lỗi; checkpoint không tiến qua lỗi chưa xử lý.

### Mã hóa và khóa

- Payload sync được mã hóa authenticated bằng data key ngẫu nhiên 256-bit; nonce không tái sử dụng. Thuật toán/tham số cụ thể được version hóa trong envelope và chốt ở threat model Gate C.
- Data key lưu trong OS credential store. Thiết bị mới nhận key qua recovery key hoặc pairing do User chủ động; OneDrive không chứa plaintext key.
- Metadata tối thiểu cần routing có thể để ngoài ciphertext nhưng không chứa hồ sơ, nội dung tập/ăn hoặc secret provider.

### Crash và mạng lỗi

- Export chỉ đánh dấu published sau atomic rename. Import áp dụng một change set trong transaction rồi mới cập nhật checkpoint.
- Retry có backoff; offline không chặn local writes. UI hiển thị pending count, last success, lỗi gần nhất và nút sync thủ công.

## Hệ quả

- OneDrive là transport eventual-consistency, không là database lock service.
- Clock skew được giảm bằng HLC nhưng vẫn phải có test skew và out-of-order delivery.
- Protocol có thể tái sử dụng cho Graph mà không đổi domain schema.

## Acceptance evidence bắt buộc ở Gate D/E

- Replay trùng, out-of-order, clock skew, concurrent update/delete và tombstone không làm hồi sinh dữ liệu.
- Crash trước/sau publish và trước/sau checkpoint không mất hoặc nhân đôi mutation.
- Sai key/corrupt envelope không làm hỏng SQLite local.
- Không có database, provider key hoặc plaintext payload trong thư mục OneDrive.
