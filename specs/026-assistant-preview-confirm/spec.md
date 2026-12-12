# Feature 026 — Trợ lý BYOK và controlled tools

**UC:** UC-33
**Gate:** C — contract, data model, threat model và test design
**Status:** Gate C approved; native mock/provider implementation complete, live acceptance blocked external
**Provider V2 ban đầu:** OpenAI Responses API chính thức
**Phạm vi runtime:** Tauri/Rust native; web thuần chỉ dùng fallback deterministic

## 1. Mục tiêu

Cung cấp trợ lý tùy chọn dùng khóa API do User sở hữu (BYOK), nhưng giữ dữ liệu local làm nguồn canonical. Rust thực hiện network call, truy cập OS credential store, validate response/tool và commit mutation. React chỉ gửi prompt, nhận event đã lọc, hiển thị proposal/diff và gửi xác nhận explicit.

## 2. Phạm vi

### Trong phạm vi

- Một provider được hỗ trợ: OpenAI tại endpoint cố định `https://api.openai.com/v1/responses`.
- API key nằm trong OS credential store dưới service namespace của ứng dụng.
- Model là metadata không bí mật, được chọn từ allowlist do ứng dụng phát hành; không nhận base URL tùy ý.
- Trả lời giải thích và proposal `calorie_adjustment` có cấu trúc.
- Streaming text có giới hạn, timeout, cancellation và retry hữu hạn.
- Schema validation, policy deterministic, preview/diff, confirm và idempotency.
- Fallback offline deterministic hiện có.

### Ngoài phạm vi

- Provider thứ hai, OpenAI-compatible endpoint tùy ý hoặc self-hosted model.
- Browser gọi provider trực tiếp hoặc lưu secret bằng localStorage, sessionStorage, IndexedDB hay SQLite.
- LLM tự ghi dữ liệu, tự chọn canonical nutrition/workout value hoặc vượt safety policy.
- Fine-tuning, vector database, retrieval cloud và agent tự chạy nền.

## 3. Yêu cầu chức năng EARS

- **FR-026-001** WHEN User lưu API key OpenAI, THE hệ thống PHẢI truyền key qua IPC tới Rust, lưu bằng OS credential store và xóa giá trị khỏi state nhập liệu sau khi command kết thúc.
- **FR-026-002** WHEN frontend hỏi trạng thái credential, THE hệ thống PHẢI chỉ trả `configured`/`not_configured` cùng metadata không bí mật và KHÔNG được trả secret.
- **FR-026-003** WHERE chạy trong browser không có Tauri native bridge, THE hệ thống KHÔNG được nhận hoặc lưu API key và PHẢI hiển thị fallback offline rõ ràng.
- **FR-026-004** WHEN User xóa credential, THE hệ thống PHẢI yêu cầu xác nhận explicit, xóa entry đúng namespace trong OS credential store và giữ dữ liệu domain nguyên vẹn.
- **FR-026-005** WHEN User gửi prompt remote, THE frontend PHẢI gọi Rust command; Rust PHẢI nạp key trực tiếp từ OS credential store và gửi request chỉ tới endpoint OpenAI HTTPS cố định.
- **FR-026-006** WHEN chuẩn bị provider request, THE hệ thống PHẢI lấy context tối thiểu cần thiết, gắn nhãn dữ liệu User là untrusted và loại secret/token/log nội bộ khỏi prompt.
- **FR-026-007** WHEN provider trả text streaming, THE hệ thống PHẢI giới hạn tổng byte/token theo cấu hình, hỗ trợ cancellation và kết thúc với trạng thái typed thay vì để stream treo vô hạn.
- **FR-026-008** WHEN provider trả proposal tool, THE hệ thống PHẢI parse bằng schema versioned, từ chối tool/field không biết và validate lại bằng policy deterministic local.
- **FR-026-009** WHEN proposal hợp lệ được tạo, THE hệ thống PHẢI lưu proposal pending có TTL và idempotency key, hiển thị before/after/reason/policy result, và KHÔNG được sửa domain row.
- **FR-026-010** WHEN User xác nhận proposal pending, THE Rust command PHẢI nạp lại state hiện tại, kiểm tra TTL/version/idempotency, chạy lại schema/policy validation và commit mutation đúng một lần.
- **FR-026-011** WHEN state canonical đã đổi sau preview, THE hệ thống PHẢI từ chối confirm với lỗi conflict và yêu cầu tạo preview mới.
- **FR-026-012** WHEN User từ chối, proposal hết hạn hoặc bị cancel, THE hệ thống PHẢI đánh dấu proposal không còn áp dụng được và KHÔNG thay đổi dữ liệu domain.
- **FR-026-013** IF không có credential, offline, timeout, rate limit hoặc provider lỗi, THEN THE hệ thống PHẢI trả typed error đã lọc, không log body chứa dữ liệu nhạy cảm và vẫn cho phép flow deterministic hoạt động.
- **FR-026-014** WHEN nhận HTTP 429 hoặc lỗi 5xx retryable, THE hệ thống PHẢI retry hữu hạn với backoff/jitter và tôn trọng `Retry-After` trong giới hạn; lỗi auth/validation KHÔNG được retry tự động.
- **FR-026-015** WHEN mutation được confirm thuộc tập sync, THE hệ thống PHẢI ghi domain row và sync outbox trong cùng SQLite transaction.
- **FR-026-016** WHEN log/telemetry/error được tạo, THE hệ thống PHẢI redact authorization header, API key, sync key, prompt đầy đủ và provider response đầy đủ.

## 4. Yêu cầu phi chức năng và security

- **NFR-026-001** Provider call không được giữ SQLite mutex/transaction trong lúc chờ network.
- **NFR-026-002** Timeout connect/request/idle phải hữu hạn và configurable trong native code.
- **NFR-026-003** Tất cả provider/tool types dùng Rust `serde` strict; tool input từ LLM luôn là untrusted.
- **NFR-026-004** Module mới phải đạt tối thiểu 80% line coverage; security branches quan trọng phải có test trực tiếp.
- **NFR-026-005** Release CSP không cần mở `connect-src` tới OpenAI vì network call nằm ở Rust.

## 5. Invariant

1. LLM không là nguồn canonical cho calorie, nutrition, workout hoặc safety policy.
2. Không có secret provider trong browser storage, SQLite, prompt, sync envelope, export bundle hoặc log.
3. Preview không phải mutation; confirm là command riêng và validate lại toàn bộ.
4. Một idempotency key chỉ tạo tối đa một domain mutation.
5. Chỉ `providerId = openai` và endpoint cố định được chấp nhận trong V2 ban đầu.

## 6. Acceptance Gate D/E

### Có thể tự động hóa không cần credential thật

- Fake credential store và mock HTTP server chứng minh set/status/delete, request shape, streaming, timeout, retry, cancellation và redaction.
- Malformed JSON, unknown tool, prompt injection và proposal ngoài policy không đổi database.
- Preview/confirm/conflict/expiry/idempotency có integration test SQLite.
- Browser-only test chứng minh không có UI nhập/lưu secret và fallback offline hoạt động.

### Blocker acceptance live

- Test request thật bị **BLOCKED_EXTERNAL** nếu chưa có OpenAI API key do User chủ động cung cấp, model được account cho phép và network tới endpoint chính thức.
- OS credential persistence smoke bị **BLOCKED_ENVIRONMENT** trên CI/headless nếu không có credential manager tương tác; phải chạy trên Windows release target.
- Không được dùng key thật trong unit test, fixture, CI variable mặc định, screenshot, log hoặc commit.

## 7. Tài liệu liên quan

- `plan.md`
- `data-model.md`
- `contracts/provider.md`
- `contracts/assistant-tool.schema.json`
- `threat-model.md`
- `tasks.md`
- `docs/ADR/0003-onedrive-record-sync.md` cho outbox của mutation đã confirm
