# Data model 026 — Assistant BYOK

## 1. SQLite metadata không bí mật

### `assistant_provider_settings`

| Cột | Kiểu | Ràng buộc / ý nghĩa |
| --- | --- | --- |
| `provider_id` | TEXT | PK, chỉ `openai` |
| `enabled` | INTEGER | 0/1 |
| `model_id` | TEXT | thuộc allowlist release |
| `contract_version` | INTEGER | bắt đầu 1 |
| `last_success_at_utc` | TEXT NULL | ISO-8601 UTC |
| `last_error_code` | TEXT NULL | mã sanitized, không body |
| `created_at_utc` | TEXT | UTC |
| `updated_at_utc` | TEXT | UTC |

Không có cột API key, authorization header hoặc provider raw response.

### `assistant_proposals`

| Cột | Kiểu | Ràng buộc / ý nghĩa |
| --- | --- | --- |
| `id` | TEXT | UUID PK |
| `kind` | TEXT | `calorie_adjustment` ở contract v1 |
| `contract_version` | INTEGER | version schema tool |
| `status` | TEXT | `pending`,`confirmed`,`rejected`,`expired`,`conflicted` |
| `input_hash` | TEXT | SHA-256 canonical context đã lọc |
| `base_record_version` | INTEGER | optimistic concurrency |
| `proposal_json` | TEXT | typed sanitized proposal; không raw provider body |
| `policy_json` | TEXT | kết quả validator deterministic |
| `idempotency_key` | TEXT | UNIQUE |
| `expires_at_utc` | TEXT | TTL hữu hạn |
| `created_at_utc` | TEXT | UTC |
| `resolved_at_utc` | TEXT NULL | UTC |

## 2. OS credential store

- Service: `com.workoutsmart.desktop`.
- Account: `assistant/provider/openai`.
- Value: API key do User cung cấp.
- SQLite chỉ suy ra `configured` bằng native status command; không cache key hay hash key.
- `Debug`, serialization và error của secret wrapper phải redact.

## 3. Rust domain types

```text
ProviderId = OpenAi
CredentialStatus = Configured | NotConfigured
AssistantRequest { conversation_id, user_text, cancellation_id }
AssistantEvent = TextDelta | ProposalReady | Completed | Failed
ProposalKind = CalorieAdjustment
ProposalStatus = Pending | Confirmed | Rejected | Expired | Conflicted
ConfirmProposal { proposal_id, idempotency_key }
```

`AssistantRequest` không nhận API key, endpoint hay arbitrary system prompt từ frontend.

## 4. Calorie adjustment contract

Payload provider chỉ là đề xuất:

- `kind = calorie_adjustment`
- `contractVersion = 1`
- `adjustmentKcal` là integer
- `reason` có giới hạn chiều dài

Rust tự tính lại TDEE/range từ profile canonical. LLM value ngoài range bị từ chối; LLM không thể thay `goalType`, `weightKg`, formula hoặc safety bound.

## 5. State transitions

```text
provider output
  → schema_invalid (không persist proposal)
  → policy_invalid (không persist proposal)
  → pending
pending → confirmed
pending → rejected
pending → expired
pending → conflicted
```

Chỉ transition `pending → confirmed` được phép tạo domain mutation. Transition và mutation phải ở cùng transaction; retry cùng idempotency key trả kết quả cũ.

## 6. Retention

- Không persist prompt/response raw mặc định.
- Proposal sanitized có thể giữ để giải thích mutation; retention phải configurable trong policy sản phẩm sau này.
- Error chỉ giữ mã, timestamp và correlation ID local.
- Xóa provider credential không xóa domain history đã confirm.
