# Research: Intelligent PT, Pantry & Meal Planning

**Feature**: 020-intelligent-pt-nutrition  
**Ngày**: 2026-11-21  
**Trạng thái**: Technical Research — Ready for Review  
**Nguồn tham chiếu**: specs/020-intelligent-pt-nutrition/spec.md, .specify/memory/constitution.md v3.0.0  
**Phạm vi**: UC-22, UC-23, UC-24

## 1\. Tổng quan kiến trúc

Feature 020 mở rộng WorkoutSmartApp với Intelligent PT sử dụng LLM tùy chọn theo mô hình Bring Your Own Key (BYOK), quản lý pantry và lập kế hoạch dinh dưỡng cá nhân.

Các nguyên tắc kiến trúc bắt buộc:

- Rule Engine v1 là nguồn canonical cho workout plan.
- BMR, TDEE, calorie target và macro được tính bằng logic deterministic.
- Food database là nguồn dữ liệu dinh dưỡng đáng tin cậy.
- LLM chỉ giải thích, cá nhân hóa cách trình bày và đề xuất phương án.
- Mọi output LLM phải qua JSON Schema và deterministic policy validators.
- Thay đổi quan trọng chỉ được áp dụng sau khi User xác nhận.
- Các tính năng cốt lõi phải hoạt động khi không có LLM.
- Backend Spring Boot chịu trách nhiệm gọi provider, bảo vệ secret và kiểm tra an toàn.
- React Web App chỉ tương tác với REST API của backend.

## 2\. D01 — Optional LLM và deterministic fallback

**Decision**

Thiết kế hai luồng xử lý:

1. Deterministic pipeline sử dụng Rule Engine, TDEE calculator, nutrition calculator và meal planner.
2. Optional LLM pipeline tạo giải thích và đề xuất, sau đó chuyển qua deterministic validators.

Deterministic pipeline hoạt động độc lập và là lựa chọn mặc định.

Khi không cấu hình provider, provider mất kết nối, timeout, circuit breaker mở hoặc output không hợp lệ, hệ thống tự động sử dụng deterministic pipeline.

Khi thiếu dữ liệu đầu vào bắt buộc, hệ thống trả trạng thái needs\_input kèm danh sách trường cần bổ sung.

Khi provider lỗi nhưng dữ liệu deterministic hợp lệ, hệ thống trả kết quả và trạng thái degraded nếu cần thông báo tình trạng dịch vụ AI.

Không để lỗi provider làm gián đoạn Today, workout tracking, pantry, meal logging hoặc tính TDEE.

**Rationale**

Đáp ứng FR-001–005, FR-032, SC-001 và Constitution §4\. Giữ khả năng sử dụng ứng dụng độc lập với chi phí, độ trễ và tính sẵn sàng của provider.

**Alternatives rejected**

- Bắt buộc cấu hình LLM khi onboarding.
- Sử dụng output LLM làm workout plan canonical.
- Trả lỗi toàn bộ Today khi provider không hoạt động.
- Tạo số liệu giả để thay thế dữ liệu hồ sơ còn thiếu.

## 3\. D02 — Provider Port và OpenAI-compatible First

**Decision**

Định nghĩa abstraction LlmProviderPort trong application layer.

Port chịu trách nhiệm kiểm tra kết nối, gửi planning request và nhận structured proposal.

Các DTO đầu vào/đầu ra độc lập với SDK hoặc giao thức riêng của nhà cung cấp.

Triển khai OpenAiCompatibleAdapter đầu tiên với các thông tin cấu hình:

- Provider type.
- Base URL.
- Model identifier.
- Encrypted API key.
- Supported capabilities.
- Connection status.
- Last tested timestamp.

Backend kiểm tra capability của provider trước khi sử dụng structured output.

Nếu model không hỗ trợ JSON mode, response vẫn phải được parse và kiểm tra bằng JSON Schema nghiêm ngặt.

Mọi provider request đi qua application service chung để thực thi ownership, timeout, retry, rate limiting, redaction và policy validation.

**Rationale**

Phù hợp Assumptions của feature 020\. Cho phép bổ sung adapter khác mà không thay đổi Rule Engine, nutrition calculator hoặc REST API.

**Alternatives rejected**

- Tích hợp trực tiếp OpenAI SDK trong controller.
- Để frontend gọi provider bằng BYOK.
- Gắn business logic vào format response của một provider.
- Triển khai nhiều provider trước khi ổn định port và contract.

## 4\. D03 — Server-side Secret Encryption và Fingerprint

**Decision**

Mã hóa API key tại backend trước khi ghi database.

Sử dụng authenticated encryption, ưu tiên AES-256-GCM với nonce ngẫu nhiên riêng cho mỗi lần mã hóa.

Gắn owner ID và config ID vào Additional Authenticated Data để phát hiện ciphertext bị chuyển sai ngữ cảnh.

Master encryption key được quản lý bên ngoài repository và hỗ trợ key\_id phục vụ rotation.

Fingerprint hiển thị sử dụng tiền tố HMAC-SHA-256 với khóa riêng phía server. Không sử dụng SHA-256 thuần của API key.

API chỉ trả provider type, endpoint, model, fingerprint, connection status và metadata không nhạy cảm.

Khi User cập nhật cấu hình mà không gửi key mới, backend giữ secret hiện tại.

Khi User cung cấp key mới, backend thay thế secret atomically.

Khi xóa provider, backend vô hiệu hóa secret và hủy hoặc bỏ kết quả planning request đang chạy.

Cấm đưa plaintext key vào API response, log, audit detail, telemetry, test snapshot, localStorage, sessionStorage hoặc IndexedDB.

Chỉ giải mã key trong phạm vi thực hiện provider request cần thiết.

**Rationale**

Đáp ứng FR-014–017, NFR-004, SC-003 và Constitution §5\. AEAD bảo vệ tính bí mật và toàn vẹn. Fingerprint có khóa giúp hạn chế khả năng suy đoán secret.

**Alternatives rejected**

- Lưu plaintext API key.
- Mã hóa bằng khóa hard-code trong source.
- Chỉ mã hóa phía frontend.
- Dùng hash không khóa làm fingerprint.
- Trả plaintext key qua GET provider config.

## 5\. D04 — Custom Endpoint SSRF, DNS và Redirect Defense

**Decision**

Backend chuẩn hóa và validate custom provider URL trước khi lưu, kiểm tra kết nối hoặc gọi LLM.

Mặc định chỉ cho phép HTTPS. Ngoại lệ HTTP chỉ áp dụng cho mock development được cấu hình rõ ràng.

Từ chối URL có userinfo, fragment hoặc cú pháp hostname/IP không rõ ràng.

Resolve toàn bộ bản ghi DNS A và AAAA trước khi kết nối.

Từ chối destination thuộc các vùng địa chỉ không được phép, bao gồm:

- Loopback.
- Private network.
- Link-local.
- Multicast.
- Reserved hoặc unspecified.
- Cloud instance metadata.
- IPv4-mapped IPv6 tương ứng với vùng bị chặn.

Nếu DNS trả nhiều địa chỉ, tất cả địa chỉ có thể được sử dụng đều phải vượt qua policy.

Sử dụng transport có khả năng pin địa chỉ IP đã được kiểm tra, tránh DNS rebinding và khoảng trống giữa kiểm tra DNS với kết nối thực tế.

TLS certificate verification và SNI vẫn phải sử dụng hostname hợp lệ của endpoint.

Tắt automatic redirect. Response HTTP 3xx được xử lý như lỗi endpoint, không tự động gửi tiếp credential.

Áp dụng outbound network restrictions và kiểm soát cấu hình proxy để hạn chế kết nối tới mạng nội bộ.

Authorization header chỉ được gắn sau khi destination đã vượt qua validation.

**Rationale**

Đáp ứng FR-018 và Constitution §5\. Ngăn endpoint do User cấu hình truy cập dịch vụ nội bộ, metadata hoặc đánh cắp credential qua redirect và DNS rebinding.

**Alternatives rejected**

- Chỉ kiểm tra hostname bằng chuỗi.
- Chỉ resolve DNS khi lưu cấu hình.
- Cho phép tự động follow redirect.
- Cho phép HTTP production.
- Kiểm tra DNS trước nhưng kết nối lại bằng hostname không được pin IP.

## 6\. D05 — Strict JSON Schema và Deterministic Policy Validators

**Decision**

Mỗi loại LLM proposal phải có JSON Schema được version hóa.

Schema bắt buộc khai báo required fields, kiểu dữ liệu, enum, giới hạn số, độ dài chuỗi và kích thước mảng.

Sử dụng additionalProperties: false cho mọi object.

Từ chối JSON sai cú pháp, duplicate keys gây mơ hồ, thiếu field, thừa field, sai kiểu, response quá lớn hoặc stream bị ngắt.

Sau schema validation, chạy các deterministic validators:

- Ownership và authorization.
- Exercise active status.
- Equipment và fitness restrictions.
- Rule Engine constraints.
- Allergy và dietary restrictions.
- Calorie và macro policy.
- Serving size và nutrition source.
- Pantry availability và unit conversion.
- Workout pain/injury safety rules.

Nutrition phải được backend tính lại từ dữ liệu xác minh.

Mọi proposal hợp lệ được lưu ở trạng thái pending.

Trước khi áp dụng, hiển thị diff, lý do và nguồn đề xuất.

Chỉ cập nhật active plan sau khi User xác nhận. Thao tác áp dụng phải idempotent.

**Rationale**

Đáp ứng FR-021–027 và SC-002\. JSON Schema bảo đảm cấu trúc. Deterministic validators bảo đảm ràng buộc domain và an toàn.

**Alternatives rejected**

- Tin tưởng hoàn toàn JSON mode.
- Chỉ validate tại frontend.
- Tự sửa âm thầm output không hợp lệ.
- Cho LLM ghi trực tiếp active workout hoặc meal plan.
- Sử dụng calories hoặc macros do LLM tự khai báo.

## 7\. D06 — Timeout, Retry, Rate Limit và Circuit Breaker

**Decision**

Mỗi provider request có connect timeout, read timeout, total deadline và response body size limit.

Cấu hình khởi điểm đề xuất:

- Connect timeout tối đa 3 giây.
- Read timeout tối đa 12 giây cho mỗi attempt.
- Total provider deadline tối đa 25 giây.
- Tối đa 3 attempts, bao gồm lần gọi đầu tiên.
- Toàn bộ provider failure phải chuyển sang deterministic fallback trước 35 giây.

Chỉ retry khi gặp timeout, HTTP 429 hoặc HTTP 5xx.

Retry sử dụng exponential backoff và full jitter, tôn trọng Retry-After nếu không vượt deadline.

Không retry lỗi 401, 403, lỗi validation, JSON/schema sai hoặc HTTP 4xx deterministic khác.

Circuit breaker được quản lý theo từng provider configuration.

Sau ngưỡng lỗi transient, circuit chuyển sang open. Sau khoảng recovery, chỉ cho phép số lượng probe giới hạn ở trạng thái half-open.

Áp dụng rate limiting theo User và ghi nhận correlation ID, latency, retry count và outcome.

**Rationale**

Đáp ứng FR-019–020, NFR-001 và SC-007\. Giới hạn độ trễ, chi phí BYOK và ảnh hưởng của provider không ổn định.

**Alternatives rejected**

- Retry vô hạn.
- Retry tất cả HTTP 4xx.
- Không đặt tổng deadline.
- Dùng một circuit breaker chung cho tất cả User.
- Chờ provider vô thời hạn trước khi fallback.

## 8\. D07 — Prompt Injection Defense và Data Minimization

**Decision**

Prompt builder sử dụng system instructions cố định và template có version.

Nội dung do User nhập, tên thực phẩm, recipe và pantry notes được xem là dữ liệu không tin cậy.

Serialize dữ liệu này vào phần riêng, tránh để nội dung nhập đóng vai trò system/developer instructions.

Không cho nội dung trong pantry hoặc recipe thay đổi provider endpoint, policy hoặc thao tác hệ thống.

Chỉ gửi những thông tin tối thiểu cần thiết cho tác vụ, gồm mục tiêu, fitness level, thiết bị, ràng buộc dinh dưỡng, định lượng đã chuẩn hóa và context liên quan trực tiếp.

Loại bỏ API key, JWT, email, địa chỉ, thông tin nhận dạng và lịch sử không cần thiết.

Áp dụng giới hạn kích thước input/output, redaction trước telemetry và deterministic validation sau response.

Provenance chỉ lưu provider type, model, prompt template version, validator version, timestamps và outcome.

**Rationale**

Đáp ứng FR-023–024 và Constitution §5\. Giảm rủi ro prompt injection, rò rỉ PII và ghi nhận dữ liệu nhạy cảm ngoài nhu cầu.

**Alternatives rejected**

- Nối nguyên văn pantry text vào system prompt.
- Gửi toàn bộ profile và history.
- Ghi full prompt/response vào log mặc định.
- Tin các chỉ dẫn xuất hiện bên trong tên thực phẩm hoặc recipe.

## 9\. D08 — Pantry Units và Conversion

**Decision**

Pantry quantity sử dụng decimal chính xác và unit thuộc danh mục được hỗ trợ.

Chỉ chuyển đổi giữa gram, milliliter, count hoặc package khi có conversion factor được xác minh.

Conversion phụ thuộc vào food identity, pack size và density khi phù hợp.

Không tự suy đoán chuyển đổi cái ↔ g, gói ↔ g hoặc ml ↔ g.

Khi thiếu conversion hoặc nutrition, trả needs\_input và đánh dấu phần tổng hợp chưa hoàn chỉnh.

Expiry được đánh giá theo local date và timezone của User.

Planner loại thực phẩm hết hạn hoặc không an toàn, đồng thời ưu tiên thực phẩm hợp lệ sắp hết hạn.

Food và portion snapshot được giữ trong meal plan/history ngay cả khi master food bị soft-delete.

**Rationale**

Đáp ứng FR-006, FR-009–013 và các Edge Cases về unit, timezone, expiry và soft-delete. Giảm rủi ro sai nutrition và vượt tồn kho.

**Alternatives rejected**

- Quy đổi một gói thành số gram mặc định.
- Sử dụng floating-point cho quantity.
- Tự đoán density hoặc nutrition.
- Tính lại lịch sử từ master food đã thay đổi.

## 10\. D09 — Pantry Idempotency và Optimistic Locking

**Decision**

Mọi pantry mutation sử dụng Idempotency-Key kết hợp owner, operation type và request hash.

Cùng key và cùng request hash phải trả lại kết quả đã ghi nhận.

Cùng key nhưng request hash khác phải trả HTTP 409.

Trong một database transaction, backend xử lý idempotency record, kiểm tra optimistic lock version và cập nhật quantity.

Quantity không được âm.

Hai thiết bị cùng sửa một pantry item với version cũ phải nhận HTTP 409 và client cần refetch.

Chỉ trừ nguyên liệu theo usage snapshot mà User đã xác nhận nấu hoặc ăn.

Việc xem meal plan, preview proposal hoặc yêu cầu giải thích không thay đổi pantry.

Planning request cũng sử dụng idempotency key và input hash để tránh lặp provider call và chi phí.

Sử dụng unique constraint và atomic commit để bảo vệ trước concurrent requests.

**Rationale**

Đáp ứng FR-007–008, FR-031 và SC-005\. Bảo đảm retry, double-tap và truy cập đồng thời không làm trừ nguyên liệu nhiều lần.

**Alternatives rejected**

- Chỉ khóa nút trên frontend.
- Kiểm tra duplicate ngoài transaction.
- Sử dụng Last-Write-Wins cho pantry quantity.
- Trừ tồn kho ngay khi tạo meal proposal.

## 11\. D10 — Nutrition Data Source và Deterministic Calculator

**Decision**

Nguồn dinh dưỡng là food database nội bộ hoặc dataset có giấy phép sử dụng phù hợp.

Mỗi food record cần có food ID, nguồn, phiên bản và nutrition trên đơn vị chuẩn.

Backend tính calories, protein, fat và carbohydrate từ verified portion và conversion.

Quy tắc làm tròn phải thống nhất ở cấp calculator.

Khi thiếu nutrition, hệ thống trả needs\_input, đánh dấu tổng incomplete và không xem dữ liệu thiếu là 0 kcal.

Grocery list được tính bằng nhu cầu nguyên liệu trừ pantry khả dụng sau khi chuẩn hóa đơn vị.

Meal planner không được sử dụng quá tồn kho đã xác minh.

Không gọi external nutrition API tại runtime.

**Rationale**

Đáp ứng FR-009–013, SC-004 và Assumptions của feature 020\. Bảo đảm nutrition có provenance, tái tính được và độc lập với LLM.

**Alternatives rejected**

- Sử dụng số calories/macros do LLM tạo.
- Tự tra cứu nutrition từ web khi planning.
- Xem nutrition thiếu là zero.
- Tính grocery list chỉ theo tên thực phẩm mà bỏ qua portion và unit.

## 12\. D11 — TDEE và Nutrition Safety Guardrails

**Decision**

BMR sử dụng công thức Mifflin–St Jeor.

TDEE bằng BMR nhân activity factor từ 1.2 đến 1.9.

Calorie target theo calorie\_goal canonical:

| Calorie goal | Điều chỉnh so với TDEE |
| --- | --: |
| maintain | 0 kcal |
| cut\_light | −300 kcal |
| cut\_fast | −500 kcal |
| bulk\_light | +300 kcal |
| bulk\_fast | +500 kcal |

Nếu thiếu cân nặng, chiều cao, tuổi, giới tính cần cho công thức hoặc activity factor, backend yêu cầu bổ sung dữ liệu trước khi tính.

Nutrition validators kiểm tra allergy, dietary restrictions, excluded foods, serving, macro tolerance và calorie safety policy.

Đối với User chưa thành niên, đang mang thai, có rối loạn ăn uống hoặc calorie target dưới ngưỡng an toàn, hệ thống chặn khuyến nghị giảm cân tích cực tự động.

Calorie safety thresholds phải được cấu hình và review bởi chuyên gia trước production.

Không tự đặt một ngưỡng y khoa chung cho mọi nhóm User.

Khi User báo đau sắc, đau tăng hoặc triệu chứng nguy hiểm, Intelligent PT chặn đề xuất tăng tải, không chẩn đoán và khuyến nghị đánh giá chuyên môn phù hợp.

**Rationale**

Tuân thủ Constitution §4, FR-001–002, FR-010 và FR-027–028\. Giữ công thức canonical và hạn chế nguy cơ từ đề xuất AI.

**Alternatives rejected**

- Để LLM tự ước lượng TDEE.
- Suy diễn dữ liệu hồ sơ còn thiếu.
- Hard-code ngưỡng y khoa tùy tiện.
- Tự thay calorie target hoặc tăng tải tập mà không qua validators và User confirmation.

## 13\. D12 — Ownership, Account Lifecycle và Provenance

**Decision**

Mọi provider config, pantry item, planning request và plan phải được backend kiểm tra authenticated owner.

Middleware thực thi quy tắc ban và soft-delete canonical cho tất cả endpoint.

Admin không được xem plaintext secret.

Planning result lưu tối thiểu input hash, snapshot cần thiết, rule version, nutrition source version, prompt version, validator version, trạng thái, outcome, fallback reason đã redact và timestamps.

Khi provider bị xóa hoặc thay đổi trong lúc planning request đang chạy, backend phải kiểm tra lại trạng thái/version trước khi lưu hoặc áp dụng kết quả.

Request không còn hợp lệ phải hủy hoặc fail-safe sang deterministic fallback.

Dữ liệu giao dịch và lịch sử tuân thủ retention đã được Constitution quy định.

**Rationale**

Đáp ứng FR-017, FR-024, FR-029–032 và Constitution §5\. Bảo vệ dữ liệu từng User và hỗ trợ truy vết quyết định.

**Alternatives rejected**

- Chỉ lọc ownership ở frontend.
- Cho Admin giải mã BYOK.
- Áp dụng output của provider đã bị thu hồi.
- Ghi toàn bộ prompt vào audit log.

## 14\. Tự đánh giá và Verification Strategy

| Hạng mục | Kiểm chứng bắt buộc | Kỳ vọng |
| --- | --- | --- |
| Optional LLM | Onboarding và Today không có provider | Hoạt động deterministic |
| Fallback | Timeout, provider failure, circuit open | Trả kết quả an toàn |
| Provider adapter | Mock OpenAI-compatible | Contract nhất quán |
| Secret security | API, log, error, browser storage | Không lộ plaintext key |
| SSRF | Private IP, metadata, DNS rebinding, redirect | Từ chối kết nối |
| JSON Schema | Missing/unknown fields, wrong type, invalid JSON | Reject output |
| Policy validators | Dị ứng, calorie policy, equipment, injury | Reject proposal vi phạm |
| Prompt injection | Pantry/recipe chứa instruction giả mạo | Không vượt chính sách |
| Pantry units | Conversion thiếu hoặc sai | needs\_input |
| Idempotency | Retry cùng key và payload | Mutation đúng một lần |
| Concurrency | Hai thiết bị sửa cùng pantry item | HTTP 409 khi version conflict |
| Nutrition | Food thiếu dữ liệu xác minh | Không tạo số liệu giả |
| Proposal | Áp dụng hoặc từ chối đề xuất | Chỉ thay plan sau xác nhận |
| Ownership | Cross-user request | Từ chối truy cập |
| Account lifecycle | Ban, soft-delete, provider removal | Enforce canonical policy |

### Performance và Quality Gates

- Today deterministic p95 ≤ 2 giây.
- Provider planning p95 ≤ 30 giây.
- Provider transient failure fallback ≤ 35 giây.
- Module mới đạt tối thiểu 80% line coverage.
- Có integration tests cho happy path, error path và authorization.
- Secret redaction được kiểm tra tự động.
- Mọi LLM output phải qua schema và policy validation.
- Pantry mutation lặp cùng idempotency key chỉ tác động tồn kho một lần.

### Kết quả được chốt trong giai đoạn Plan

- Dataset production phải có license/provenance được owner duyệt; record chưa VERIFIED không
  được tính vào tổng. Test dùng fixture có source/version rõ ràng.
- Pantry units/conversion, safety profile, dietary constraints và nutrition verification được
  mô hình hóa trong [data-model.md](./data-model.md).
- JSON Schemas Draft 2020-12 cho meal/workout/review và REST contract được version hóa trong
  [contracts/](./contracts/).
- Idempotency unique key/request hash, transaction boundaries và migration ordering được chốt
  trong data model và [plan.md](./plan.md).
- Safe defaults: connect 3s, read 12s, total 25s, tối đa 3 attempts, response-size hard limit
  do configuration quản lý; chỉ timeout/429/5xx được retry.
- Calorie/macro safety policy và master encryption/fingerprint keys là deployment inputs
  bắt buộc, fail-closed khi thiếu. Giá trị y khoa không được suy đoán trong source.
- Gate E phải benchmark timeout/p95 thực tế và dependency/security scan trước production.

## 15\. Kết luận nghiên cứu

Feature 020 có thể triển khai trên stack React 18, Spring Boot 3.3 và PostgreSQL 18 bằng kiến trúc deterministic-first với optional LLM provider adapter.

Mười hai quyết định trên bao phủ yêu cầu chức năng, bảo mật, độ tin cậy, tính toàn vẹn dữ liệu và an toàn dinh dưỡng của feature.

Các giá trị timeout/retry được đưa ra là cấu hình khởi điểm để kiểm chứng. Các ngưỡng an toàn dinh dưỡng phải được chuyên gia phê duyệt trước production.

**Kết quả tự đánh giá**: Đủ cơ sở kỹ thuật để chuyển sang Speckit Plan sau khi các quyết định được review.
