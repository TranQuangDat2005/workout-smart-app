# Threat model 034

| Threat | Control | Evidence |
| --- | --- | --- |
| Prompt/history quá lớn | 20 message, 32 KiB context, per-message validation | Repository/provider tests |
| Frontend giả thread/owner | UUID + tồn tại thread validate ở Rust | IPC tests |
| Raw provider payload lọt SQLite | Chỉ repository nhận normalized text | Schema/content scan test |
| Partial/error response thành history | Persist exchange chỉ sau provider success, một transaction | Fault test |
| Xóa thread đang request | Runtime kiểm conversation đang active | Concurrency test |
| Prompt injection từ history | System policy tách riêng, history chỉ là untrusted role/content | Request-body tests |
| Secret trong message response | Provider key không đi qua repository/frontend | Serialization tests |
