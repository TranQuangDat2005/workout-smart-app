# Plan 028 — Encrypted selected-folder sync

## 1. Dependency order

1. Hoàn thiện native SQLite repositories cho synchronized domains.
2. Ordered append-only migration runner.
3. Persistent device/HLC/outbox tables và mutation integration.
4. Envelope codec + crypto + key store/recovery.
5. Folder picker/layout/atomic publisher.
6. Consumer/checkpoint/pending/quarantine.
7. Device retirement/compaction.
8. UI status/manual sync và acceptance.

Không triển khai transport trước transactional outbox; nếu không sẽ mất invariant FR-V2-017.

## 2. Kiến trúc

```text
Domain command
  → SQLite transaction: domain + HLC + outbox
  → publisher: outbox → canonical payload → AEAD → temp → flush → rename
  → selected OneDrive folder
  → consumer: scan → validate → decrypt → schema/policy
  → SQLite transaction: domain + applied_changes + checkpoint
```

Network/file wait không giữ SQLite transaction. Publisher claim item ngắn hạn, release lock rồi thực hiện IO, sau đó transaction ngắn để mark published.

## 3. Crypto suite v1

- `XCHACHA20_POLY1305`.
- Data key 32 byte từ OS CSPRNG.
- Nonce 24 byte random cho từng envelope; nonce nằm trong authenticated header.
- AAD là canonical JSON/CBOR của public header không gồm ciphertext.
- Recovery KEK dùng Argon2id với salt/params versioned rồi XChaCha20-Poly1305 wrap data key.
- Không tự thiết kế primitive; reject algorithm/version không hỗ trợ.

## 4. Folder publish/apply

- Namespace mỗi device, sequence filename zero-padded và immutable.
- Temp file cùng directory để rename atomic trong cùng filesystem.
- Sau write gọi flush/sync file trước rename; best-effort directory sync theo platform.
- Existing final file: verify hash/header khớp logical change; mismatch → quarantine/error, không overwrite.
- Consumer không tin extension/filename; mọi metadata phải khớp authenticated envelope.

## 5. File code dự kiến

- `web/src-tauri/src/sync/{mod.rs,hlc.rs,envelope.rs,crypto.rs,repository.rs,folder_transport.rs,recovery.rs,engine.rs}`
- `web/src-tauri/src/credentials.rs`
- `web/src-tauri/src/db/{mod.rs,migrations.rs}`
- `web/src/desktop/sync.ts`
- `web/src/features/settings/{SyncSettings.tsx,SyncStatus.tsx}`
- Append-only SQLite migrations sau domain migrations đã duyệt.

## 6. Dependency dự kiến

- `chacha20poly1305`, `argon2`, `rand`/`getrandom`, `sha2`, `base64`, `secrecy`, `zeroize`.
- `chrono`, `uuid` với serde, `thiserror`, `tempfile`, `walkdir`.
- `tauri-plugin-dialog` và `@tauri-apps/plugin-dialog` cho directory picker với least privilege.
- `proptest` dev dependency cho HLC/replay properties.

## 7. Rollout

- Sync mặc định off.
- Bật sync yêu cầu folder + key/recovery acknowledgment.
- Mọi local feature tiếp tục hoạt động nếu sync lỗi.
- Protocol/envelope version tăng khi breaking change; reader không đoán version.
- Graph adapter chỉ sau ADR riêng; không nằm trong task list này.
