# Threat model 028 — Encrypted folder sync

## 1. Tài sản

- Sync data key và recovery passphrase.
- Domain payload workout/nutrition/profile/pantry.
- Integrity/order của change set, HLC và tombstone.
- Local SQLite availability/integrity.
- Device identity/checkpoints.

## 2. Adversary

- Có thể đọc/sửa/xóa/thêm/reorder file trong OneDrive folder.
- Có thể tạo conflict copy, partial file, oversized file và filename giả.
- Không mặc định có quyền vào OS credential store hoặc process memory.
- Remote device có thể cũ, lỗi hoặc bị retire.

## 3. Threat-to-control

| Threat | Control | Evidence |
| --- | --- | --- |
| Đọc plaintext từ cloud | AEAD mọi payload; routing metadata tối thiểu | plaintext marker scan |
| Tamper/replay | AAD/tag + `changeId` + applied table | crypto/replay tests |
| Nonce reuse | CSPRNG 24-byte nonce; uniqueness test; key versioning | property/statistical test |
| Wrong key/corrupt data phá DB | decrypt/validate trước transaction; quarantine | integration test |
| Filename/header spoof | không tin filename; verify authenticated header | mismatch test |
| Out-of-order/clock skew | per-device sequence + HLC tuple | property tests |
| Tombstone resurrection | winner metadata retained; compaction quorum | conflict tests |
| Crash mất/nhân đôi change | domain+outbox tx; temp/flush/rename; applied+checkpoint tx | fault injection |
| Missing parent | pending queue; FK luôn on | dependency test |
| SQLite/WAL leak | path rejection + publisher allowlist + folder scan | security test |
| Key trong browser/SQLite | OS keyring only; no read-key IPC | secret scan |
| Weak recovery passphrase | Argon2id params, confirmation/strength guidance, no storage | recovery tests/UI review |
| Zip/file bomb tương tự | envelope byte cap, bounded parser, no recursive arbitrary file parse | oversized test |
| Symlink/path escape | canonical path/root validation; safe create-new | filesystem tests |
| Malicious retired device | explicit retire, per-device namespace; future changes still conflict normally | lifecycle tests |

## 4. Metadata leakage chấp nhận

Folder có thể lộ app namespace, device UUID, sequence/change cadence, ciphertext size, key version và approximate activity timing từ filesystem. Không được lộ entity type, profile, workout/nutrition content hoặc secret. Padding payload nằm ngoài v1 và phải được nêu trong privacy disclosure.

## 5. Recovery risk

- Mất mọi OS credential + recovery passphrase làm dữ liệu remote không thể decrypt.
- Người có recovery package và passphrase có thể lấy data key.
- Không upload plaintext recovery key; không tự gửi recovery secret qua provider/email.

## 6. Residual risk

- Compromised local OS/process có thể đọc key khi app chạy.
- OneDrive có thể xóa/rollback toàn bộ folder; sync không thay backup.
- Folder transport không cung cấp trusted global lock.

UI phải nói rõ sync không phải backup duy nhất.

## 7. Graph boundary

Graph OAuth bị loại khỏi threat surface v1. Bất kỳ Graph adapter nào cần ADR/threat model riêng cho scopes, token lifecycle, redirect và account switching.
