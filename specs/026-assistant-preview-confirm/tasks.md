# Tasks 026 — Gate C → D/E

Checkbox không được dùng làm evidence. Mỗi task chỉ chuyển `PASS` khi có file/lệnh/kết quả cụ thể trong nhật ký implementation sau này.

| ID | Xong | Gate | Task | Evidence bắt buộc | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| T026-01 | [x] | C | Review EARS/provider/tool contract/threat model | Review record + unresolved questions = 0 | PASS |
| T026-02 | [x] | D | Refactor migration registry và persist calorie settings | Rust migration/repository tests | PASS |
| T026-03 | [x] | D | Implement `SecretStore`, keyring và fake store | Unit tests + secret scan | PASS |
| T026-04 | [x] | D | Implement set/status/delete IPC, không có read-secret IPC | Command tests + capability review | PASS |
| T026-05 | [x] | D | Implement OpenAI request/stream/cancel/timeout/retry | Mock HTTP integration tests | PASS |
| T026-06 | [x] | D | Implement context minimizer và redaction | Snapshot/adversarial tests | PASS |
| T026-07 | [x] | D | Implement strict tool decode và deterministic policy | Schema/policy tests | PASS |
| T026-08 | [x] | D | Implement pending preview/confirm/reject/expiry/conflict | SQLite transaction/idempotency tests | PASS |
| T026-09 | [x] | D | Ghi mutation + sync outbox cùng transaction | Integration test khi sync schema tồn tại | PASS |
| T026-10 | [x] | D | UI settings/chat accessible, browser fallback không secret | React tests + accessibility evidence | PASS |
| T026-11 | [x] | E | Rust fmt/test/clippy và coverage ≥80% module mới | Command output + coverage report | PASS_ASSISTANT_AGGREGATE_87_60 |
| T026-12 | [x] | E | Windows OS credential persistence/delete smoke | Release-device evidence | PASS_WINDOWS_CREDENTIAL_MANAGER |
| T026-13 | [ ] | E | OpenAI live request smoke | Sanitized result, no key/log | BLOCKED_EXTERNAL_CREDENTIAL_NETWORK |

## Test matrix tối thiểu

- Credential: set/replace/status/delete/store unavailable.
- Provider: success, fragmented stream, timeout, cancellation, 401, 429, 5xx, malformed/oversized response.
- Tool: unknown tool/field, boundary amount, policy reject, missing profile, prompt injection.
- Mutation: no write before confirm, double confirm, expired proposal, stale base version, transaction rollback.
- Privacy: marker key absent from SQLite, browser storage, logs, prompt snapshot và error.

## Blocker policy

- Không có key/network chỉ block T026-13, không block mock integration.
- Headless CI không có credential manager chỉ block T026-12, không cho phép thay bằng browser storage.
- Không tuyên bố feature hoàn tất Gate E khi T026-12 hoặc T026-13 chưa có evidence thật; phải báo trạng thái partial/blocker.
