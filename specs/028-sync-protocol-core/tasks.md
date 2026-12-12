# Tasks 028 — Gate C → D/E

Không dùng checkbox làm evidence. `PASS` yêu cầu lệnh, fixture và kết quả cụ thể trong nhật ký implementation sau này.

| ID | Xong | Gate | Task | Evidence bắt buộc | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| T028-01 | [x] | C | Review protocol/crypto/layout/threat model | Review record, open question = 0 | PASS |
| T028-02 | [x] | D | Native repositories cho synchronized domains | Migration/repository tests | PASS_ALL_DOMAIN_RELATIONAL_PROJECTIONS |
| T028-03 | [x] | D | Ordered migrations + sync tables | Fresh/rerun/upgrade tests | PASS |
| T028-04 | [x] | D | Persistent HLC/device/sequence | Unit + property tests | PASS |
| T028-05 | [x] | D | Domain mutation + outbox cùng transaction | Rollback integration tests | PASS_ALL_DOMAIN_TRANSACTION |
| T028-06 | [x] | D | Envelope codec + XChaCha20-Poly1305 | Known/tamper/wrong-key tests | PASS |
| T028-07 | [x] | D | OS key store + Argon2id recovery | Fake store + recovery tests | PASS_WINDOWS_KEYRING_AND_RECOVERY |
| T028-08 | [x] | D | Native folder picker/path validation | Filesystem security tests | PASS |
| T028-09 | [x] | D | Atomic publisher/crash recovery | Fault-injection tests | PASS |
| T028-10 | [x] | D | Consumer/idempotency/LWW/tombstone | Multi-device integration tests | PASS_ALL_DOMAIN_CONVERGENCE |
| T028-11 | [x] | D | Pending dependency/quarantine/checkpoint | Gap/corrupt/FK tests | PASS |
| T028-12 | [x] | D | Device retirement/180-day compaction | Lifecycle tests with fake clock | PASS |
| T028-13 | [x] | D | Status/manual sync accessible UI | React/native adapter tests | PASS |
| T028-14 | [x] | E | Secret/plaintext/database artifact scan | Automated selected-folder scan | PASS |
| T028-15 | [x] | E | Rust fmt/test/clippy + coverage ≥80% | Command/coverage evidence | PASS_NATIVE_LINES_80_58 |
| T028-16 | [x] | E | Windows keyring/recovery smoke | Release-device evidence | PASS_WINDOWS_CREDENTIAL_MANAGER |
| T028-17 | [ ] | E | Two-device real OneDrive convergence | Two-device/network evidence | BLOCKED_EXTERNAL_TWO_DEVICE_ONEDRIVE |

## Fault matrix tối thiểu

- Duplicate, out-of-order, clock backward/skew, update/update, update/delete, stale resurrection.
- Crash trước/sau temp write, flush, rename, mark-published, domain apply và checkpoint.
- Wrong key, tampered header/ciphertext, unknown version, oversized/truncated envelope.
- Sequence gap, missing parent, retired device và compaction boundary.
- SQLite/WAL/SHM/key/plaintext marker absent khỏi selected folder.

## Blocker policy

- Không có OneDrive/two devices chỉ block T028-17; temporary-folder multi-device tests vẫn bắt buộc.
- Không có interactive credential manager chỉ block T028-16; không được lưu key vào browser/SQLite để né blocker.
- Graph OAuth không phải task hoặc workaround trong Feature 028.
