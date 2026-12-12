# Contract 033 — Multi-provider native IPC v2

## Types

`ProviderKind = openai | anthropic | gemini | openrouter | ollama | openai_compatible`.

`ProviderSummary` gồm `id`, `kind`, `name`, `baseUrl`, `enabled`, `isDefault`, `credentialRequired`, `configured`, `models`, `selectedModelId`, `lastSuccessAtUtc`, `lastErrorCode`. Không có secret.

## Commands

- `list_llm_providers() -> ProviderSummary[]`
- `save_llm_provider(input) -> ProviderSummary`
- `set_llm_provider_credential({ providerId, apiKey }) -> ProviderSummary`
- `delete_llm_provider_credential({ providerId, confirmation: "DELETE" })`
- `delete_llm_provider({ providerId, confirmation: "DELETE" })`
- `select_llm_model({ providerId, modelId }) -> ProviderSummary`
- `discover_llm_models({ providerId }) -> ModelSummary[]`
- `test_llm_provider({ providerId }) -> ConnectionTestResult`
- `start_assistant_request_v2({ conversationId, userText, cancellationId, providerId?, modelId? }) -> NativeAssistantResponse`

## Validation

- IDs phải UUID hợp lệ; string trim, giới hạn byte và reject control character.
- Remote base URL bắt buộc HTTPS, không user-info/query/fragment; local HTTP chỉ loopback với Ollama/custom local.
- Chặn link-local, unspecified, multicast, private remote IP và DNS rebinding bằng resolve/connect policy; không follow redirect khác origin.
- Custom headers chỉ cho tên hợp lệ và cấm `authorization`, `proxy-authorization`, `x-api-key`, `api-key`, `cookie`, `set-cookie`, `host`.
- API key 8..8192 byte, write-only; field trống khi edit không ghi đè key cũ.
- Model 1..200 ký tự và phải thuộc provider catalog đã lưu trước khi request.

## Normalized response

Mọi adapter trả `text`, optional strict proposal và metadata sanitized. Raw provider body không persist/log/IPC. Error dùng mã chung: `credential_missing`, `provider_auth_failed`, `provider_rate_limited`, `provider_timeout`, `provider_unavailable`, `provider_protocol_error`, `provider_config_invalid`, `model_not_found`, `request_cancelled`.

