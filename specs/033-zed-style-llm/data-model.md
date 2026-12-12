# Data model 033 — LLM provider registry

Migration 013 là append-only và không sửa bảng/migration cũ.

## `llm_providers`

| Cột | Kiểu/ràng buộc |
| --- | --- |
| `id` | TEXT PK, UUID do Rust tạo |
| `kind` | TEXT: `openai`, `anthropic`, `gemini`, `openrouter`, `ollama`, `openai_compatible` |
| `name` | TEXT 1..80 |
| `base_url` | TEXT 1..2048, validated ở Rust |
| `enabled` | INTEGER 0/1 |
| `is_default` | INTEGER 0/1; partial unique index chỉ một default |
| `credential_required` | INTEGER 0/1 |
| `credential_configured` | Không lưu; tính từ OS credential store |
| `custom_headers_json` | JSON object allowlist, không secret header |
| `created_at_utc`, `updated_at_utc` | TEXT UTC |

## `llm_models`

| Cột | Kiểu/ràng buộc |
| --- | --- |
| `provider_id` | FK → `llm_providers(id)` ON DELETE CASCADE |
| `model_id` | TEXT 1..200 |
| `display_name` | TEXT 1..200 |
| `context_window` | INTEGER nullable, >0 |
| `max_output_tokens` | INTEGER nullable, >0 |
| `supports_tools` | INTEGER 0/1 |
| `supports_streaming` | INTEGER 0/1 |
| `is_default` | INTEGER 0/1; một default/provider |
| `source` | `builtin`, `discovered`, `custom` |

PK ghép `(provider_id, model_id)`.

## Secret

- Service: `com.workoutsmart.desktop`.
- Account: `assistant/provider/{provider_uuid}`.
- SQLite chỉ có trạng thái/cấu hình không bí mật; không có key, bearer token hoặc secret header.

## Migration legacy

- Tạo provider OpenAI UUID ổn định `00000000-0000-0000-0000-000000000001`.
- Copy `enabled`, `model_id`, timestamps và error metadata từ `assistant_provider_settings` sang registry mới.
- Không xóa bảng cũ; runtime mới chỉ đọc registry mới.

