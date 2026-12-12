# Plan 026 — BYOK OpenAI qua native Rust

## 1. Kiến trúc đích

```text
React assistant/settings
  → typed Tauri IPC
  → Rust assistant service
      → OS credential store
      → context minimizer/redactor
      → OpenAI Responses API
      → strict decoder + deterministic policy
      → pending proposal repository
  → React preview/diff
  → separate confirm IPC
  → Rust revalidation + SQLite transaction (+ sync outbox)
```

Browser-only giữ `answerLocally` làm fallback; browser không có contract lưu secret và không gọi provider trực tiếp.

## 2. Quyết định kỹ thuật

- Provider duy nhất: `openai`; endpoint được compile/config cố định, không nhận URL từ frontend.
- Rust dùng HTTP client với TLS rustls, timeout và streaming parser.
- Secret store được che sau trait để unit test dùng fake store; production dùng OS credential store.
- Frontend chỉ nhận trạng thái credential và provider events đã lọc.
- Provider response được decode thành union `assistant_message | tool_proposal`; tool proposal phải khớp JSON Schema và Rust type strict.
- Proposal pending chứa snapshot/version của state canonical, TTL và idempotency key; không chứa API key hoặc provider raw body.
- Confirm command không tin proposal do frontend gửi lại; frontend chỉ gửi `proposalId` và `idempotencyKey`.

## 3. Lát cắt triển khai

### Slice A — native persistence prerequisite

- Mở rộng profile native cho `calorieStrategy` và `customCalorieAdjustment` bằng migration append-only.
- Tạo migration registry ordered thay hard-code migration 001.
- Bổ sung repository proposal pending và typed command error.

### Slice B — credential lifecycle

- `SecretStore` trait, keyring adapter và fake adapter.
- IPC set/status/delete; không có IPC đọc secret.
- Settings UI chỉ tồn tại trong Tauri runtime; clear input sau submit.

### Slice C — provider read-only chat

- OpenAI request builder, context minimizer, streaming, timeout/cancel/retry.
- Chỉ trả assistant text; chưa bật mutation tool cho tới khi redaction/network tests pass.

### Slice D — controlled tool

- Tool schema `calorie_adjustment`.
- Decode → deterministic policy → pending proposal → preview.
- Confirm/reject/expiry/conflict/idempotency.
- Domain mutation và sync outbox cùng transaction khi sync schema đã có.

### Slice E — hardening và acceptance

- Prompt injection, malformed stream, oversized response, secret scan và crash/error redaction.
- Windows Credential Manager smoke.
- Live OpenAI smoke chỉ khi User cung cấp credential và network.

## 4. File code dự kiến (không thuộc Gate C documentation change)

- `web/src-tauri/src/credentials.rs`
- `web/src-tauri/src/assistant/{mod.rs,provider.rs,openai.rs,prompt.rs,tools.rs,policy.rs}`
- `web/src-tauri/src/db/{mod.rs,migrations.rs}`
- `web/src/desktop/assistant.ts`
- `web/src/features/settings/AssistantProviderSettings.tsx`
- `web/src/features/assistant/AssistantWorkspace.tsx`

## 5. Dependency dự kiến

Rust: `keyring`, `secrecy`, `zeroize`, `reqwest` (`json`,`stream`,`rustls-tls`), `tokio`, `futures-util`, `url`, `thiserror`, `schemars`, `jsonschema`, `serde_path_to_error`.

Version patch chính xác được khóa trong `Cargo.lock` khi implement; thêm dependency có thể cần network nếu cache local chưa có.

## 6. Validation strategy

1. Unit: policy, schema, redaction, retry classification, context minimization.
2. Integration mock: fake keyring + local HTTP server + SQLite temp database.
3. UI: no-secret browser mode, preview, confirm, conflict và error text accessible.
4. Security scan: SQLite/log/browser storage không chứa marker secret.
5. Live smoke: external blocker, không là điều kiện để unit/integration mock chạy.

## 7. Rollout và rollback

- Feature remote assistant mặc định disabled cho tới khi credential tồn tại.
- Lỗi provider không vô hiệu hóa deterministic assistant.
- Xóa credential tắt remote provider nhưng không xóa profile/proposal history đã sanitized.
- Nếu provider contract thay đổi, tăng contract version; không nới schema để chấp nhận output mơ hồ.
