# Data model 028 — Sync protocol

## 1. SQLite tables

### `sync_devices`

`device_id` UUID PK, `display_name`, `status(active|retired)`, `created_at_utc`, `retired_at_utc`, `last_seen_hlc_*`. Không chứa credential.

### `sync_clock`

Một row local: `device_id`, `next_sequence`, `hlc_physical_ms`, `hlc_counter`, `updated_at_utc`. Update trong cùng transaction với local mutation/outbox.

### `sync_outbox`

| Field | Ý nghĩa |
| --- | --- |
| `change_id` | UUID unique |
| `change_set_id` | UUID cho transactional group |
| `device_id`, `sequence` | UNIQUE per device |
| `schema_version` | payload schema |
| `entity_type`, `entity_id` | routing nội bộ trước encrypt |
| `operation` | `upsert`/`delete` |
| `record_version` | optimistic record version |
| `hlc_physical_ms`, `hlc_counter` | winner candidate |
| `payload_json` | local outbox plaintext trong SQLite; không provider secret |
| `status` | pending/publishing/published/error |
| `attempt_count`, `last_error_code` | retry state |
| `published_at_utc` | nullable |

Outbox payload ở local SQLite, không nằm plaintext trong selected folder.

### `sync_applied_changes`

`change_id` PK, `source_device_id`, `source_sequence`, `change_set_id`, `applied_at_utc`, `result(applied|stale)`. Duplicate replay kiểm tra bảng này.

### `sync_checkpoints`

PK `source_device_id`; `contiguous_sequence`, `updated_at_utc`. Chỉ tăng contiguous, không nhảy gap.

### `sync_pending_changes`

Envelope đã authenticate/decrypt nhưng thiếu dependency: source device/sequence/change ID, encrypted-file reference, dependency IDs, reason, created/retry timestamps. Không bỏ FK.

### `sync_quarantine`

File reference, observed device/sequence nếu parse được, sanitized reason, content hash, timestamps/resolution. Không lưu decrypted secret/raw payload vào log.

### Entity sync head

Mỗi synchronized entity có `record_version`, winner HLC tuple và `tombstone`. Có thể là cột trên entity hoặc bảng `sync_entity_heads`; lựa chọn phải thống nhất theo mapping Gate D.

### ACK and device lifecycle

`sync_device_ack(observer_device_id, source_device_id, contiguous_sequence)` stores ACK vectors received through encrypted envelopes. `sync_local_ack_state` separates observed domain sequence from protocol ACK sequence to prevent ACK loops. Entity heads store `winner_sequence`; compaction removes a tombstone only after every active device ACKs past its exact delete source/sequence. Retirement is an encrypted, idempotent lifecycle change.

## 2. HLC rules

Tuple sort: physical ms, counter, lexical device UUID string.

- Local event: `physical=max(now,last.physical)`; tăng counter nếu physical không tiến.
- Receive: merge local, remote và now theo HLC algorithm; kết quả phải lớn hơn remote/local trước đó.
- Clock skew không thay đổi conflict rule.

## 3. Envelope public/private model

Public authenticated header chỉ gồm format/crypto version, key version, device ID, sequence, change/change-set ID, nonce và ciphertext hash/length cần thiết. Entity type/ID, operation, HLC và payload nằm trong ciphertext.

## 4. Recovery model

`RecoveryPackageV1` gồm format version, KDF `ARGON2ID`, salt, memory/time/parallelism params, wrap nonce và wrapped data key. Passphrase và plaintext data key không serialize.

## 5. Synchronized set

Chỉ entity đã có native schema, stable UUID, version/HLC và transactional repository mới được opt-in. Provider settings secret, local UI preferences, logs, quarantine contents và database files không sync.

## 6. Retention/compaction

- Published envelope immutable; retention cleanup chỉ theo approved compaction protocol.
- Tombstone tối thiểu 180 ngày.
- Device đã mất phải được User retire explicit trước khi bỏ khỏi checkpoint quorum.
