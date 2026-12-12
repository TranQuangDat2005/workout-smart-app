# Feature 028 — Encrypted selected-folder record sync

**UC:** UC-34
**Gate:** C — protocol, crypto, persistence, transport và threat model
**Status:** Gate C approved; implementation native đang thực hiện
**ADR:** `docs/ADR/0003-onedrive-record-sync.md`
**Transport V2:** thư mục do User chọn và OneDrive desktop client đồng bộ; KHÔNG Microsoft Graph/OAuth

## 1. Mục tiêu

Đồng bộ record bất đồng bộ giữa các installation mà SQLite vẫn là nguồn local chính. Mỗi thiết bị publish immutable authenticated-encrypted envelope vào namespace riêng; consumer replay idempotent, resolve LWW bằng HLC và không bao giờ copy SQLite/WAL/SHM.

## 2. Phạm vi

### Trong phạm vi

- Device identity/sequence và Hybrid Logical Clock persistent.
- Domain mutation + sync outbox cùng SQLite transaction.
- XChaCha20-Poly1305 envelope versioned với random data key 256-bit.
- Data key trong OS credential store; recovery package được wrap bằng passphrase User.
- User chọn thư mục qua native directory picker; OneDrive client chịu trách nhiệm vận chuyển file.
- Atomic immutable publish, checkpoint, pending dependency, quarantine và manual sync/status.
- Tombstone, device retirement và compaction policy tối thiểu 180 ngày.

### Ngoài phạm vi

- Microsoft Graph, Azure app registration, OAuth, refresh token hoặc Graph scopes.
- Copy/backup SQLite database qua OneDrive.
- Realtime lock, server coordinator hoặc multi-user account.
- Secret provider trong sync payload.

## 3. Yêu cầu chức năng EARS

- **FR-028-001** WHEN installation khởi tạo sync, THE hệ thống PHẢI tạo `deviceId` UUID và sequence/HLC state persistent bằng random nguồn OS.
- **FR-028-002** WHEN local mutation thuộc tập sync commit, THE hệ thống PHẢI ghi domain row, record version/HLC và `sync_outbox` trong cùng SQLite transaction.
- **FR-028-003** WHEN nhiều row tạo một invariant, THE hệ thống PHẢI phát hành một transactional change set có idempotency key và apply all-or-nothing.
- **FR-028-004** WHEN User bật sync lần đầu, THE hệ thống PHẢI tạo data key 256-bit bằng CSPRNG và lưu chỉ trong OS credential store.
- **FR-028-005** WHEN User chọn thư mục sync, THE hệ thống PHẢI dùng native directory picker, canonicalize/validate path và từ chối app-data/database directory.
- **FR-028-006** WHERE transport V2, THE hệ thống PHẢI chỉ đọc/ghi layout selected-folder đã version hóa và KHÔNG khởi tạo Graph OAuth hoặc nhận Azure credential.
- **FR-028-007** WHEN publish outbox item, THE hệ thống PHẢI serialize canonical payload, dùng nonce ngẫu nhiên không tái sử dụng, authenticated-encrypt và ghi file tạm cùng directory trước atomic rename.
- **FR-028-008** WHEN atomic rename hoàn tất, THE hệ thống PHẢI mới đánh dấu outbox published; retry sau crash PHẢI không tạo logical change thứ hai.
- **FR-028-009** WHEN scan remote namespace, THE hệ thống PHẢI xử lý theo device/sequence, phát hiện gap và KHÔNG dùng thời gian file đến làm conflict clock.
- **FR-028-010** WHEN envelope được đọc, THE hệ thống PHẢI validate size/header/version, authenticate/decrypt rồi mới parse payload hoặc mở transaction domain.
- **FR-028-011** WHEN nhận `changeId` đã có trong `applied_changes`, THE hệ thống PHẢI bỏ qua mutation và trả kết quả idempotent.
- **FR-028-012** WHEN nhận change mới hơn, THE hệ thống PHẢI so tuple `(hlcPhysicalMs, hlcCounter, deviceId)` và apply LWW trong một SQLite transaction.
- **FR-028-013** WHEN nhận change cũ hơn hoặc bằng winner, THE hệ thống PHẢI không đổi record nhưng vẫn đánh dấu change đã xử lý nếu hợp lệ.
- **FR-028-014** WHEN nhận delete thắng conflict, THE hệ thống PHẢI lưu tombstone; stale upsert KHÔNG được hồi sinh record.
- **FR-028-015** WHEN parent dependency chưa tồn tại, THE hệ thống PHẢI giữ change ở pending, không tắt foreign key và không advance checkpoint qua sequence chưa giải quyết.
- **FR-028-016** WHEN envelope corrupt, sai key hoặc unsupported, THE hệ thống PHẢI quarantine metadata/file reference, không đổi domain rows và không advance checkpoint qua lỗi.
- **FR-028-017** WHEN apply change set thành công, THE hệ thống PHẢI commit domain mutation, `applied_changes` và checkpoint atomically.
- **FR-028-018** WHEN local clock lùi hoặc merge remote HLC, THE hệ thống PHẢI tăng HLC theo algorithm monotonic và không phát hành tuple nhỏ hơn local winner.
- **FR-028-019** WHEN User tạo recovery package, THE hệ thống PHẢI wrap data key bằng key dẫn xuất Argon2id từ passphrase, random salt và AEAD; không lưu passphrase/plaintext key.
- **FR-028-020** WHEN thiết bị mới import recovery package hợp lệ, THE hệ thống PHẢI unwrap key trong Rust và lưu vào OS credential store trước khi decrypt envelope.
- **FR-028-021** WHEN User retire device, THE hệ thống PHẢI ghi trạng thái explicit; tombstone chỉ compact sau tối thiểu 180 ngày và mọi device chưa retire đã checkpoint qua delete.
- **FR-028-022** WHEN sync offline hoặc folder unavailable, THE hệ thống PHẢI giữ local mutation hoạt động, giữ outbox pending và hiển thị typed status/error.
- **FR-028-023** WHEN frontend hỏi sync status, THE hệ thống PHẢI trả pending count, last success, last sanitized error, folder display path và manual-sync availability; KHÔNG trả data key/passphrase.
- **FR-028-024** WHEN ghi selected folder, THE hệ thống KHÔNG được ghi database, WAL, SHM, provider key, plaintext domain payload hoặc plaintext recovery key.

- **FR-028-025** WHEN thiết bị áp dụng các domain envelope liên tục, THE hệ thống PHẢI phát hành ACK được mã hóa cho sequence domain cao nhất và KHÔNG ĐƯỢC tạo vòng lặp ACK-của-ACK.
- **FR-028-026** WHEN quét namespace thiết bị hoặc envelope, THE hệ thống PHẢI từ chối symlink, protocol không khớp, path traversal và tên file hoặc định danh không canonical.

## 4. Invariant

1. SQLite local là source of truth trên mỗi device; folder không phải database/lock service.
2. Một device chỉ ghi immutable envelope trong namespace của chính nó.
3. `changeId` và change-set idempotency key là global UUID.
4. Conflict chỉ dùng HLC tuple, không dùng mtime/file arrival.
5. Header routing là tối thiểu và được authenticate làm AAD.
6. Secret provider không bao giờ thuộc synchronized entity set.
7. Checkpoint không vượt sequence gap, corrupt envelope hoặc pending dependency chưa giải quyết.

## 5. Acceptance Gate D/E

### Tự động không cần OneDrive account

- Temporary-folder transport mô phỏng nhiều device, duplicate, out-of-order, gap và conflict copy.
- Crypto test: tamper header/ciphertext, wrong key, truncated/oversized/unsupported envelope, recovery wrap/unwrap.
- Crash injection trước/sau write/flush/rename/published marker và trước/sau apply/checkpoint.
- Plaintext marker scan chứng minh folder không chứa database/key/domain plaintext.

### Blocker acceptance thật

- Hai-device convergence qua OneDrive desktop client là **BLOCKED_EXTERNAL_TWO_DEVICE_ONEDRIVE** nếu thiếu hai installation/profile đã sign-in, network và folder sync thật.
- Windows OS credential/recovery smoke là **BLOCKED_ENVIRONMENT** nếu runner không có credential manager tương tác.
- Microsoft Graph không phải blocker vì nằm ngoài scope; không được thêm OAuth để thay selected-folder acceptance.

## 6. Tài liệu liên quan

- `plan.md`
- `data-model.md`
- `contracts/envelope.schema.json`
- `contracts/folder-layout.md`
- `threat-model.md`
- `tasks.md`
