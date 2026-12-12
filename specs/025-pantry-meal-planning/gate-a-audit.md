# Feature 025 — Gate A audit

**Ngày:** 2026-11-23  
**Quyết định:** **PASS trong phạm vi audit/discovery**  
**Giới hạn:** Chưa xác nhận implementation Feature 025 hoặc Rust runtime tests.

## Evidence

| Mục | Evidence trực tiếp | Kết luận |
| --- | --- | --- |
| Authoritative pantry/meal write | `PantryWorkspace.tsx:70,74`; `pantryStore.ts:23-27`; `documentStore.ts`; `documents.rs:114-146` | UI xác nhận trong TypeScript rồi batch-save nutrition + pantry qua native JSON document path |
| Document/projection/outbox | `documents.rs:114-146`: transaction 114, app_document 121, projection 132, enqueue 133, commit 146 | Ba effect nằm trong cùng SQLite transaction |
| Rollback tests | `projection.rs:931,1085` | Có source tests cho invalid projection và nutrition+pantry batch rollback |
| Pantry idempotency hiện tại | `pantry.ts:37-46,119-126` | `consumedKeys` dedupe mức document; chưa có durable receipt + payload hash |
| Macro hiện tại | `nutrition.ts:36,38,39` | TDEE/target/macro ở TypeScript; protein 1.6g/kg, fat 25%, floating point; chưa có effective-dated revision |
| Sync apply | `sync/repository.rs:378-494` | Transaction, applied-change dedupe, HLC/LWW, tombstone, projection/document, checkpoint và commit |
| Sync dependency | `sync/repository.rs:147-193` | Pantry thiếu food parent được giữ pending |
| Migration | `migrations/mod.rs` | Registry liên tục 001→014; highest = 014 `assistant_threads`; runner transactional |
| Legacy | ADR 0004; Feature 032 APPROVED; migration 010 | Không hồi sinh V1 importer; phải bảo toàn V2 app_document và migration metadata hiện hữu |

SQLite là local durable store nhưng `app_document` JSON hiện là authoritative payload; relational tables là projection có thể rebuild. Relational source-of-truth cutover của Feature 025 chưa được triển khai.

## Verification

- Targeted Jest: **4 suites, 19 tests PASS** (`pantry`, `nutrition`, `documentStore`, `PantryWorkspace`).
- `cargo test`: **BLOCKED**, lệnh `cargo` không có trong environment. Không tuyên bố Rust runtime PASS.
- Worktree scoped có nhiều file untracked; phải bảo toàn.
- Không đọc secret, không commit/push/deploy.

## Findings và disposition

| ID | Finding | Disposition |
| --- | --- | --- |
| A-F01 | JSON `consumedKeys` không đủ receipt/hash | Gate B/C, D2/D5/D6 |
| A-F02 | Macro hard-code và TypeScript floating point | Gate B/C, D3 |
| A-F03 | Chưa có `MacroTargetRevision` | Gate B/C, D3 |
| A-F04 | JSON document vẫn authoritative | Gate B/C, D0/D6 cutover |
| A-F05 | Cargo toolchain thiếu | Gate D/E verification blocker |
| A-F06 | V2 data và migration 010 phải bất biến | Gate C, D0/D6 |

## Task decision

| Task | Status | Evidence |
| --- | --- | --- |
| T025-A01 | PASS | Tài liệu bắt buộc, branch/worktree và baseline đã audit |
| T025-A02 | PASS | Authoritative writes và transaction boundary đã xác định |
| T025-A03 | PASS | Replay/dedupe/conflict, migration 014 và legacy disposition đã xác định |
| T025-A04 | PASS | Findings, blockers và bước chuyển gate được ghi nhận |

**Gate A PASS chỉ có nghĩa audit đã đủ để thiết kế.** Gate B/C phải khóa contract trước khi code; Gate D/E chưa PASS.
