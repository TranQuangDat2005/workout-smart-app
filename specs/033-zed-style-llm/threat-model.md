# Threat model 033 — Multi-provider và custom endpoint

## Tài sản và trust boundary

API keys, dữ liệu sức khỏe cá nhân, chi phí provider, canonical domain state và sync key. React là untrusted UI; Rust là network/secret/database boundary; OS credential store là nơi persist secret; mọi provider output là untrusted.

## Threat-to-test

| Threat | Mitigation | Evidence bắt buộc |
| --- | --- | --- |
| Secret vào SQLite/browser/log | Write-only IPC, keyring theo UUID, redacted errors | marker scan + repository test |
| SSRF qua custom base URL | URL policy, DNS/IP validation, loopback exception rõ ràng | table-driven URL tests |
| Redirect bypass | Không follow cross-origin redirect | mock redirect test |
| Secret gửi sai host | Credential chỉ gắn sau endpoint validation, host bound | request capture test |
| Secret trong custom header | Forbidden header allowlist | validation tests |
| DNS rebinding/private IP | Resolve trước connect và reject non-public remote | resolver abstraction tests |
| Prompt injection/tool abuse | Context tagging, strict schema, deterministic policy | adversarial proposal tests |
| LLM tự mutation | Preview/confirm + version/idempotency check | integration regression |
| Stream/response bomb | Byte/token/event cap + timeout/cancel | oversized/idle tests |
| Provider xóa nhưng key còn | Delete workflow xóa keyring; typed partial failure | memory/keyring smoke |
| UI lộ key | Password input clear trong `finally`, không read API | component/storage marker test |
| Local Ollama bị nhầm remote | Chỉ `localhost`, `127.0.0.1`, `[::1]` qua HTTP | URL tests |

## Privacy disclosure

Panel phải hiển thị provider/model đang dùng và nhắc rằng prompt cùng context tối thiểu sẽ rời thiết bị khi dùng remote. Ollama loopback được gắn nhãn local. Offline assistant vẫn khả dụng khi tất cả provider tắt.

## Gate C exit

Data model, IPC, URL/secret policy, adapters, UI state và test matrix đã chốt; ambiguity blocking = 0. Live provider smoke cần key do User chủ động cung cấp và không được giả lập thành PASS.

