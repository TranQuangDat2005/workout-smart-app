# Contract 026 — OpenAI native provider v1

## 1. Provider identity

- `providerId`: `openai`
- Transport: HTTPS từ Rust native.
- Endpoint: `https://api.openai.com/v1/responses`.
- Base URL không phải user setting và không được truyền qua IPC.
- Credential lấy từ OS credential store tại thời điểm request.

## 2. Native IPC

### `set_provider_credential`

Input: `{ providerId: "openai", apiKey: string }`.

Output: `{ providerId: "openai", configured: true }`.

Rust trim/validate non-empty và giới hạn chiều dài, ghi keyring, không log input. Frontend clear field trong `finally`.

### `get_provider_status`

Output gồm `providerId`, `configured`, `enabled`, `modelId`, `lastSuccessAtUtc`, `lastErrorCode`. Không có secret hoặc key hint.

### `delete_provider_credential`

Input: `{ providerId: "openai", confirmation: "DELETE" }`.

Idempotent; không xóa domain data.

### `start_assistant_request`

Input chỉ gồm conversation ID, user text có giới hạn và cancellation ID. Output là request ID; event stream trả text delta/proposal/completion/error đã sanitized.

### `confirm_assistant_proposal`

Input: `{ proposalId, idempotencyKey }`. Frontend không gửi lại amount/before/policy. Rust đọc proposal pending và canonical state từ repository.

## 3. Request policy

- Authorization header chỉ được tạo trong Rust ngay trước HTTP call.
- Context dùng allowlist field; secret, token, log, filesystem path và dữ liệu ngoài câu hỏi bị loại.
- User text được bao như untrusted content, không nối vào system/developer instruction.
- Model ID phải thuộc allowlist release.
- Request body/output limits, connect timeout, total timeout và idle timeout là hữu hạn.

## 4. Response policy

- Chấp nhận assistant text và tool payload được khai báo trong `assistant-tool.schema.json`.
- Unknown event/tool/field gây typed protocol error.
- Raw response không persist và không trả nguyên vẹn vào log.
- Text delta được giới hạn tổng kích thước và được escape/render như text, không raw HTML.

## 5. Error contract

Mã public tối thiểu:

- `credential_missing`
- `credential_store_unavailable`
- `provider_auth_failed`
- `provider_rate_limited`
- `provider_timeout`
- `provider_unavailable`
- `provider_protocol_error`
- `proposal_schema_invalid`
- `proposal_policy_rejected`
- `proposal_expired`
- `proposal_conflict`
- `request_cancelled`

Message public không chứa key, authorization header, request body đầy đủ hoặc response body đầy đủ.

## 6. Retry

- Auth 401/403: không retry.
- Validation/protocol 4xx: không retry.
- 429: retry hữu hạn, dùng `Retry-After` trong cap.
- 5xx/network transient: exponential backoff + jitter, hữu hạn.
- Cancellation dừng retry và stream ngay khi an toàn.

## 7. Compatibility

Contract v1 chỉ hỗ trợ OpenAI. Thêm provider hoặc custom endpoint cần spec/threat-model mới; không dùng provider ID giả để bypass endpoint allowlist.
