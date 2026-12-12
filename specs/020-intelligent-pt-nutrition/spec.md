# Feature Specification: Intelligent PT, Pantry & Meal Planning

> **V2 lifecycle (2026-11-21):** Các contract server/JWT/ownership trong tài liệu này đã bị supersede bởi UC-31/UC-33 và kiến trúc desktop local-first. Giữ nội dung dưới đây làm nguồn nghiệp vụ V1; Gate C của slice AI phải chuyển ownership sang local profile, secret sang OS credential store và mutation sang typed tool + preview/confirm trước khi implementation.

**Feature Branch**: `feature/intelligent-pt-nutrition`  
**Created**: 2026-11-21  
**Status**: Draft for independent review  
**Use cases**: UC-22, UC-23, UC-24

## User Scenarios & Testing

### User Story 1 — Today hoạt động không cần AI (Priority: P1)

Là người mới, User muốn thấy một màn Today duy nhất gồm buổi tập tiếp theo, calo/macro còn lại, nguyên liệu sắp hết hạn và hành động cần làm mà không bắt buộc cấu hình AI.

**Independent Test**: Tài khoản không có provider vẫn hoàn tất onboarding, nhận TDEE/calorie target, workout Rule Engine và meal plan deterministic rồi bắt đầu buổi tập trong không quá 3 lần chạm.

**Acceptance Scenarios**:

1. **Given** User có đủ hồ sơ cơ thể nhưng chưa cấu hình provider, **When** mở Today, **Then** hệ thống hiển thị workout canonical, calorie/macro còn lại và CTA tiếp theo mà không báo lỗi AI.
2. **Given** hồ sơ thiếu dữ liệu bắt buộc, **When** mở Today, **Then** hệ thống hiển thị checklist ngắn dẫn tới đúng trường cần bổ sung thay vì tạo số liệu giả.
3. **Given** provider đang lỗi, **When** User tải lại Today, **Then** hệ thống dùng dữ liệu deterministic gần nhất và gắn trạng thái degraded không chặn tracking.

### User Story 2 — Pantry và kế hoạch ăn theo TDEE (Priority: P1)

Là User, tôi muốn khai báo đồ đang có trong tủ lạnh/pantry để nhận kế hoạch ăn phù hợp calorie target, macro, dị ứng, thời gian nấu và ngân sách, đồng thời biết cần mua thêm gì.

**Independent Test**: Với pantry và mục tiêu đã biết, hệ thống sinh kế hoạch 1 ngày, dùng món sắp hết hạn trước, không chứa dị ứng, nutrition được tính lại từ food database và grocery list bằng đúng phần thiếu.

**Acceptance Scenarios**:

1. **Given** pantry có số lượng và hạn dùng, **When** User tạo meal plan, **Then** planner ưu tiên thực phẩm hợp lệ sắp hết hạn và không dùng quá tồn kho.
2. **Given** recipe chứa món dị ứng, **When** validator chạy, **Then** recipe bị loại hoặc thay thế trước khi hiển thị.
3. **Given** một thực phẩm thiếu nutrition, **When** planner cần món đó, **Then** hệ thống đánh dấu cần bổ sung dữ liệu và không tự bịa calo/macro.
4. **Given** User xác nhận đã nấu/ăn, **When** cập nhật pantry, **Then** lượng tồn bị trừ đúng một lần dù client gửi lại cùng idempotency key.

### User Story 3 — Cấu hình LLM Provider BYOK an toàn (Priority: P1)

Là User có tài khoản AI riêng, tôi muốn nhập endpoint/model/API key để Intelligent PT dùng provider của tôi mà bí mật không bị lộ và app vẫn dùng được khi provider thất bại.

**Independent Test**: Tạo cấu hình OpenAI-compatible bằng mock provider, API chỉ trả fingerprint, test connection có timeout; xóa key khỏi request/response/log; endpoint private/metadata bị từ chối.

**Acceptance Scenarios**:

1. **Given** cấu hình hợp lệ, **When** test connection thành công, **Then** hệ thống lưu key đã mã hóa và trả provider/model/fingerprint/last-tested, không trả plaintext.
2. **Given** endpoint resolve tới private, loopback, link-local hoặc metadata IP, **When** User lưu/test, **Then** hệ thống từ chối trước khi gửi credential.
3. **Given** provider trả 401 hoặc output sai schema, **When** lập kế hoạch, **Then** hệ thống không retry mù quáng, không áp dụng output và fallback deterministic.
4. **Given** provider trả 429/5xx/timeout, **When** retry budget còn, **Then** hệ thống retry có backoff+jitter; khi vượt budget thì mở circuit và fallback.

### User Story 4 — PT cá nhân hóa có kiểm soát (Priority: P2)

Là User, tôi muốn PT giải thích kế hoạch, đề xuất thay bài/progression/deload theo RPE, đau, thiết bị và lịch rảnh, nhưng tôi luôn thấy lý do và chủ động xác nhận thay đổi.

**Independent Test**: Một đề xuất thay bài chỉ chứa bài active phù hợp thiết bị/hạn chế, có diff và lý do; plan không đổi cho tới khi User xác nhận.

**Acceptance Scenarios**:

1. **Given** User báo đau sắc/đau tăng, **When** PT phân tích check-in, **Then** hệ thống dừng đề xuất tăng tải, đưa cảnh báo an toàn và khuyến nghị đánh giá chuyên môn phù hợp.
2. **Given** User không có dụng cụ của bài hiện tại, **When** yêu cầu thay bài, **Then** hệ thống chỉ đề xuất bài active phù hợp cùng pattern/nhóm cơ và validator kiểm tra trước khi hiển thị.
3. **Given** đề xuất hợp lệ, **When** User chọn “Áp dụng”, **Then** hệ thống hiển thị diff cuối và cập nhật plan một lần; chọn “Bỏ qua” không làm đổi plan.

### User Story 5 — Review tuần và điều chỉnh minh bạch (Priority: P3)

Là User, tôi muốn xem adherence tập/ăn, xu hướng cân nặng, RPE/đau và nguyên liệu lãng phí để hiểu vì sao kế hoạch tuần sau thay đổi.

**Independent Test**: Review dùng dữ liệu đã ghi, phân biệt dữ liệu thiếu, không suy diễn chẩn đoán và tạo đề xuất tuần sau trong các guardrail canonical.

## Edge Cases

- DST/timezone đổi khi Today, hạn dùng hoặc workout session đang mở.
- Hai thiết bị đồng thời tiêu thụ cùng pantry item; optimistic lock trả 409 và client refetch.
- Đơn vị không quy đổi được giữa cái/gói/ml/g; planner không được tự đoán conversion.
- Provider stream bị ngắt, response quá lớn, JSON thừa field, model không hỗ trợ JSON mode.
- DNS rebinding hoặc redirect làm endpoint đổi sang mạng bị cấm.
- Pantry name/recipe chứa prompt injection hoặc chuỗi giống secret.
- User là trẻ vị thành niên, đang mang thai, có rối loạn ăn uống hoặc đặt calorie target dưới ngưỡng policy.
- Food bị soft-delete nhưng đang được snapshot trong meal plan/history.
- Provider bị xóa trong lúc planning request đang chạy; request bị cancel/fail safe, không mất plan deterministic.

## Requirements

### Functional Requirements

- **FR-001**: WHEN User hoàn tất onboarding, THE hệ thống SHALL tính BMR Mifflin-St Jeor, TDEE theo hệ số 1.2–1.9 và calorie target theo `maintain`, `cut_light`, `cut_fast`, `bulk_light`, `bulk_fast` canonical; WHERE dùng `custom`, THE hệ thống SHALL chỉ chấp nhận offset sau calorie safety policy version hóa, không mặc định input lạ thành maintain.
- **FR-002**: WHERE thiếu cân nặng, chiều cao, tuổi, giới tính dùng cho công thức hoặc mức vận động, THE hệ thống SHALL không tính TDEE và SHALL yêu cầu đúng dữ liệu còn thiếu.
- **FR-003**: THE hệ thống SHALL tạo workout plan canonical bằng Rule Engine v1 từ goal_type × fitness_level × equipment, độc lập với LLM.
- **FR-004**: WHERE provider không được cấu hình, không khỏe hoặc circuit đang mở, THE hệ thống SHALL dùng planner deterministic và SHALL không chặn Today, workout tracking, meal logging hoặc pantry.
- **FR-005**: WHEN User mở Today, THE hệ thống SHALL tổng hợp workout hôm nay, calorie/macro còn lại, pantry sắp hết hạn và một CTA ưu tiên.
- **FR-006**: WHEN User thêm pantry item, THE hệ thống SHALL validate ownership food, quantity > 0, unit được hỗ trợ, timezone/date và hạn dùng hợp lệ.
- **FR-007**: WHEN User sửa/tiêu thụ pantry item, THE hệ thống SHALL dùng optimistic locking và idempotency key; request lặp SHALL trả cùng kết quả mà không trừ tồn kho lần hai.
- **FR-008**: WHEN User xác nhận đã nấu/ăn, THE hệ thống SHALL trừ pantry theo usage snapshot đã xác nhận; việc chỉ xem/gợi ý SHALL không thay đổi tồn kho.
- **FR-009**: WHEN sinh meal plan, THE hệ thống SHALL lấy calorie/macro từ food database và deterministic calculator theo macro policy version hóa, không lấy số do LLM tự khai báo; WHERE nutrition verification hoặc macro policy chưa đủ, THE hệ thống SHALL trả `needs_input` thay vì active plan.
- **FR-010**: WHEN sinh meal plan, THE hệ thống SHALL kiểm tra dị ứng, chế độ ăn, thực phẩm bị loại, calorie policy, macro tolerance, serving và tồn kho trước khi hiển thị.
- **FR-011**: WHERE nutrition hoặc conversion của nguyên liệu chưa đủ, THE hệ thống SHALL đánh dấu `needs_input`, loại số chưa xác minh khỏi tổng và không bịa giá trị.
- **FR-012**: WHEN meal plan thiếu nguyên liệu, THE hệ thống SHALL tạo grocery list theo phần thiếu sau khi trừ pantry hợp lệ.
- **FR-013**: WHEN nhiều pantry item cùng phù hợp, THE planner SHALL ưu tiên hạn dùng sớm hơn trong giới hạn an toàn và sở thích User.
- **FR-014**: WHEN User tạo provider config, THE backend SHALL mã hóa API key trước khi lưu và SHALL chỉ trả fingerprint, trạng thái cùng metadata không nhạy cảm.
- **FR-015**: THE web client SHALL không lưu API key trong localStorage, sessionStorage, IndexedDB, analytics hoặc log.
- **FR-016**: WHEN User cập nhật provider mà không gửi key mới, THE hệ thống SHALL giữ secret hiện tại; WHEN gửi key mới, SHALL thay thế atomically.
- **FR-017**: WHEN User xóa provider, THE hệ thống SHALL xóa/cô lập secret và SHALL chuyển planning sang deterministic fallback.
- **FR-018**: WHEN base URL được lưu/test, THE backend SHALL chuẩn hóa URL, yêu cầu HTTPS trừ mock development được cấu hình rõ, resolve DNS và chặn loopback/private/link-local/multicast/metadata ở mọi redirect.
- **FR-019**: WHEN gọi provider, THE hệ thống SHALL áp dụng connect/read/total timeout, giới hạn response body, rate limit theo User và circuit breaker theo provider config.
- **FR-020**: WHERE lỗi là timeout, 429 hoặc 5xx, THE hệ thống SHALL retry trong budget với exponential backoff+jitter; WHERE lỗi là auth, validation hoặc 4xx deterministic, SHALL không retry.
- **FR-021**: WHEN provider trả output, THE hệ thống SHALL validate JSON Schema nghiêm ngặt và từ chối unknown/thiếu/sai kiểu field theo contract.
- **FR-022**: WHEN output qua schema, THE hệ thống SHALL tiếp tục chạy workout, nutrition, allergy và safety policy validators trước khi lưu/hiển thị.
- **FR-023**: THE prompt builder SHALL coi text từ User/pantry/recipe là dữ liệu không tin cậy, tách khỏi system instructions và tối thiểu hóa PII.
- **FR-024**: WHEN lưu provenance, THE hệ thống SHALL lưu provider type, model, prompt template version, validator version, timestamps và outcome nhưng SHALL không lưu API key hoặc prompt PII không cần thiết.
- **FR-025**: WHEN Intelligent PT đề xuất thay workout/meal plan quan trọng, THE hệ thống SHALL hiển thị diff, lý do và nguồn; SHALL không áp dụng trước khi User xác nhận.
- **FR-026**: WHEN User từ chối đề xuất, THE hệ thống SHALL giữ nguyên active plan và SHALL ghi nhận phản hồi không nhạy cảm để cải thiện lần sau.
- **FR-027**: WHERE User báo đau sắc, đau tăng, chấn thương nghiêm trọng hoặc triệu chứng nguy hiểm, THE hệ thống SHALL không tăng tải/không chẩn đoán và SHALL hiển thị hướng dẫn tìm trợ giúp chuyên môn phù hợp.
- **FR-028**: WHERE hồ sơ cho biết User là trẻ vị thành niên, đang mang thai hoặc có rối loạn ăn uống, THE hệ thống SHALL áp dụng policy hạn chế calorie advice và SHALL không tạo mục tiêu giảm cân tích cực tự động.
- **FR-029**: WHEN User bị ban/deleted, THE middleware SHALL áp dụng quy tắc account canonical cho toàn bộ provider, pantry và planning endpoint.
- **FR-030**: THE hệ thống SHALL đảm bảo mọi provider config, pantry item, plan và planning request chỉ truy cập được bởi chủ sở hữu; Admin không được xem plaintext secret.
- **FR-031**: WHEN planning request được tạo lại với cùng idempotency key và input hash, THE hệ thống SHALL trả request/result hiện có thay vì tính phí/gọi provider lần nữa.
- **FR-032**: WHEN User xem weekly review, THE hệ thống SHALL phân biệt số liệu ghi nhận, số liệu thiếu và suy luận; đề xuất SHALL nằm trong Rule Engine/calorie policy.

### Non-Functional Requirements

- **NFR-001**: Today deterministic p95 ≤ 2 giây; provider planning p95 ≤ 30 giây trước timeout/fallback.
- **NFR-002**: Module mới phải có ≥80% line coverage; endpoint có integration test happy/error/authorization.
- **NFR-003**: UI responsive và keyboard accessible; touch target ≥44px; lỗi có text, không chỉ màu.
- **NFR-004**: Secret redaction phải có automated test cho request/response/log/error path.
- **NFR-005**: Planning request phải observable bằng correlation ID, latency, retry count, outcome/fallback và token/usage nếu provider trả; không ghi nội dung nhạy cảm mặc định.
- **NFR-006**: Migration append-only, index theo owner/date/status và có compatibility strategy cho deployment rolling.

### Key Entities

- **PantryItem**: tồn kho theo User, food/snapshot name, lượng/đơn vị/vị trí/hạn dùng/leftover/version.
- **AiProviderConfig**: provider type, endpoint, model, encrypted secret, fingerprint, capability/status.
- **PlanningRequest**: lệnh idempotent, input hash/snapshot tối thiểu, trạng thái, retry/failure/provenance.
- **MealPlan / MealPlanItem**: kế hoạch theo ngày/bữa, portion, nutrition deterministic, pantry usage, validation status.
- **PlanProposal**: diff workout/meal, lý do, validation outcome, pending/accepted/rejected/expired.

## Success Criteria

- **SC-001**: 100% luồng Today/workout/meal logging/pantry cốt lõi hoạt động khi không có provider.
- **SC-002**: 100% output LLM được schema + policy validate; không output chưa validate nào được áp dụng.
- **SC-003**: 0 API key plaintext trong API response, browser storage, log và test snapshot.
- **SC-004**: 100% meal plan không chứa dị ứng đã khai báo và nutrition tổng được tính từ dữ liệu xác minh.
- **SC-005**: Pantry mutation lặp cùng idempotency key không làm thay đổi quantity quá một lần.
- **SC-006**: User có thể bắt đầu workout từ Today trong ≤3 tương tác và xác nhận meal plan trong ≤5 tương tác sau khi dữ liệu đủ.
- **SC-007**: Provider transient failure fallback trong ≤35 giây; deterministic features không mất dữ liệu.

## Assumptions

- OpenAI-compatible là adapter đầu tiên; provider khác thêm qua cùng port.
- Food database nội bộ/dataset được cấp phép là nguồn nutrition; không gọi nutrition API runtime trong feature này.
- Calorie safety thresholds cụ thể được cấu hình và review bởi chuyên gia trước production; spec không hard-code một ngưỡng y khoa chung cho mọi đối tượng.
- Mobile triển khai sau web nhưng API contract không khóa vào trình duyệt.

## Out of Scope

- Chẩn đoán/điều trị y khoa, meal plan điều trị bệnh, kê đơn bổ sung.
- LLM tự động thay plan, tự trừ pantry hoặc gửi dữ liệu mà User chưa xác nhận.
- Fine-tune/huấn luyện model, host model, thanh toán token/provider.
- Wearable, live coaching/video call và chat.

