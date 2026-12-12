# Threat model 026 — BYOK assistant

## 1. Tài sản cần bảo vệ

- OpenAI API key.
- Sync data key và recovery secret không liên quan nhưng có cùng process boundary.
- Profile, body metrics, nutrition, workout và pantry data.
- Canonical policy/mutation state.
- Chi phí/rate limit của tài khoản provider.

## 2. Trust boundaries

1. React/WebView: untrusted input/UI; không được giữ persistent secret.
2. Tauri IPC: mọi input phải validate lại ở Rust.
3. Rust process: trust boundary cho secret, network và database.
4. OS credential store: nơi duy nhất persist API key.
5. OpenAI endpoint: external processor; chỉ nhận context tối thiểu có disclosure.
6. Provider output: luôn untrusted dù request thành công.

## 3. Threat và mitigation

| Threat | Mitigation bắt buộc | Evidence |
| --- | --- | --- |
| Secret vào browser storage | Không có storage adapter secret; test marker scan local/session storage và IndexedDB contract | UI/integration test |
| Secret vào SQLite/log/error | Secret wrapper redact, structured logging allowlist, DB/log scan | Rust security test |
| IPC đọc secret | Không định nghĩa command trả secret; chỉ status | command inventory test |
| SSRF/custom endpoint | Endpoint OpenAI cố định; không nhận URL từ frontend/SQLite | validation test |
| Prompt injection | User/context là untrusted data; tool allowlist; output schema + policy | adversarial tests |
| LLM tự mutation | Preview/confirm command riêng; revalidate state/policy | SQLite integration |
| Replay confirm | UNIQUE idempotency key + transactional state transition | retry test |
| TOCTOU giữa preview/confirm | `base_record_version` và conflict response | concurrency test |
| Chi phí do retry/oversize | size/token cap, timeout, cancellation, bounded retry | mock provider tests |
| Malicious stream | event/byte cap, strict parser, unknown event reject | fuzz/fragment tests |
| Provider data leakage | context minimization, no secret, explicit remote indicator | request snapshot test |
| Key left after delete | keyring delete + status verify; typed partial failure | Windows smoke |
| Supply-chain/TLS downgrade | rustls, lockfile, HTTPS fixed endpoint, dependency audit | build/audit evidence |

## 4. Privacy disclosure

Trước lần gọi remote đầu tiên, UI phải nói rõ câu hỏi và context tối thiểu sẽ rời thiết bị tới OpenAI. Tắt remote provider phải giữ toàn bộ core flow offline.

## 5. Không giải quyết bằng thiết kế này

- Provider-side retention beyond provider/account controls.
- Compromised OS account hoặc compromised process memory.
- User tự đưa secret vào nội dung prompt.

Các rủi ro này phải được nêu trong UI/help; ứng dụng vẫn redact secret mà nó nhận diện được nhưng không cam kết phát hiện mọi secret do User nhập.

## 6. Exit criteria Gate C

- Endpoint/provider/tool schema/version đã chốt.
- Không có đường đọc secret từ frontend.
- Threat-to-test mapping đầy đủ trong `tasks.md`.
- Live credential test được đánh dấu blocker external, không thay bằng credential giả rồi tuyên bố live pass.
