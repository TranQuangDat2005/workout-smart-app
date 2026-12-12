# Plan 033 — Zed-style LLM Providers và right chat panel

## Gate A — Audit

- Giữ assistant proposal/policy hiện có làm canonical mutation boundary.
- Thay singleton OpenAI settings/client bằng provider registry có adapter typed.
- Tách provider settings khỏi chat UI; chat panel là shell-level feature.
- Không dùng code hoặc asset của Zed; chỉ triển khai behavioral parity theo yêu cầu User.

## Gate B — Baseline

- General Spec tăng lên 2.2.0 và bổ sung UC-36/FR-V2-020..026.
- Feature 026 provider v1 được supersede ở phần transport/settings; proposal contract tiếp tục dùng.
- SQLite migration mới append-only; không sửa migration 004 hoặc các migration cũ.

## Gate C — Thiết kế

### Kiến trúc

```text
Settings / Right Chat Panel
          │ typed IPC, no secret reads
          ▼
ProviderRegistry ── CredentialStore(provider UUID)
          │
          ├─ OpenAI Responses adapter
          ├─ Anthropic Messages adapter
          ├─ Gemini generateContent adapter
          └─ OpenAI-compatible adapter (OpenRouter/Ollama/custom)
          │
          ▼
NormalizedAssistantResponse → existing schema/policy → preview → confirm
```

### Slice D1 — Persistence và IPC

- Migration 013 tạo `llm_providers`, `llm_models`, migrate cấu hình OpenAI cũ idempotently.
- CRUD/list/select-default/credential commands với typed validation.
- Dynamic keyring account `assistant/provider/{uuid}`.

### Slice D2 — Provider adapters

- Chuẩn hóa request/response/error/cancel/timeout/retry.
- OpenAI, Anthropic, Gemini, OpenRouter/Ollama/custom OpenAI-compatible.
- Model discovery và connection test qua mock HTTP; không cần credential thật để đóng local tests.

### Slice D3 — Settings

- `LlmProviderSettings` trong trang Cài đặt.
- Catalog card, add/edit form, API key write-only, model list/default, test connection, enable/delete.
- Browser mode chỉ giải thích desktop boundary, không render secret form.

### Slice D4 — Right chat panel

- `AssistantPanel` gắn vào `WorkoutWorkspace` shell, không còn assistant như full-page nav bắt buộc.
- Header có provider/model selector và nút Settings/close.
- Message viewport, composer, cancel, empty/offline state và proposal preview/confirm.
- Desktop split pane; mobile overlay; Escape/focus semantics.

### Slice E — Verification và release

- Test coverage module mới ≥80%.
- Jest/lint/build/E2E; Cargo test/fmt/clippy/coverage; Tauri NSIS 2.2.0.
- Hash artifact, release note, nhật ký; chỉ giữ installer mới nhất và checksum sau xác minh.

## Quyết định tương thích

- Provider OpenAI legacy trở thành một row built-in có UUID ổn định; credential account cũ được đọc/migrate an toàn ở lần lưu/khởi tạo, không trả key qua IPC.
- Conversation history chỉ giữ trong memory ở slice này; không persist prompt/response để giảm dữ liệu nhạy cảm.
- `localhost`/loopback chỉ được phép cho Ollama/custom local; endpoint remote bắt buộc HTTPS.
- Header `Authorization`, `x-api-key` và `key` do adapter/credential store quản lý; User không được lưu secret trong custom headers SQLite.

