# Implementation Plan: Intelligent PT, Pantry & Meal Planning

**Branch**: `feature/intelligent-pt-nutrition` | **Date**: 2026-11-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/020-intelligent-pt-nutrition/spec.md`

## Summary

Mở rộng ứng dụng hiện hữu bằng màn Today tổng hợp, pantry, meal planning deterministic,
grocery list và Intelligent PT dùng LLM tùy chọn theo BYOK. Rule Engine v1, TDEE,
food database và policy validators vẫn là nguồn canonical. LLM chỉ sinh giải thích hoặc
đề xuất có cấu trúc; mọi output phải qua JSON Schema và validators, còn thay đổi quan trọng
chỉ được áp dụng sau xác nhận idempotent của User.

Thiết kế bổ sung các package Spring Boot theo kiến trúc Controller → Service → Repository →
Entity, các migration Flyway append-only V20–V24, REST/OpenAPI contract và các màn React
theo feature. Provider gọi từ backend qua port `LlmProviderPort`; thiếu provider, timeout,
circuit mở hoặc output không hợp lệ đều chuyển sang deterministic fallback.

## Technical Context

**Language/Version**: Java 17, Spring Boot 3.3.0; TypeScript 5.5 strict, React 18.3

**Primary Dependencies**: Spring Web/Security/Data JPA/Validation, Flyway, Jackson,
Springdoc OpenAPI; bổ sung JSON Schema validator tương thích Jackson và Resilience4j cho
timeout/retry/rate-limit/circuit-breaker; React Router, Axios, Jest, React Testing Library

**Storage**: PostgreSQL 18; API key mã hóa AES-256-GCM trong DB, master/fingerprint keys
nằm ngoài repository; không lưu secret trong browser storage

**Testing**: JUnit 5 + Mockito + Spring MockMvc/H2 PostgreSQL mode; WireMock hoặc mock HTTP
server cho provider; JaCoCo ≥80% module mới; Jest + React Testing Library cho Web

**Target Platform**: Spring Boot REST API và React SPA responsive; Flutter dùng cùng contract
ở phase sau nhưng không triển khai trong feature này

**Project Type**: Web application có backend REST và frontend SPA trong monorepo

**Performance Goals**: Today deterministic p95 ≤2 giây; provider planning p95 ≤30 giây;
fallback sau lỗi transient ≤35 giây; UI cho phép bắt đầu workout trong ≤3 tương tác và xác
nhận meal plan trong ≤5 tương tác khi dữ liệu đủ

**Constraints**: Không thay Rule Engine/TDEE bằng LLM; không plaintext secret; ownership từ
JWT; SSRF defense sau DNS resolution và không follow redirect; provider deadline 25 giây,
tối đa 3 attempts; response body giới hạn cấu hình; pantry mutation/proposal acceptance
idempotent; optimistic locking trả 409; migration append-only; không runtime nutrition API

**Scale/Scope**: 5 user stories, 32 FR, 6 NFR, 14 bảng mới, 5 migration, một adapter
OpenAI-compatible ban đầu, khoảng 20 endpoint feature và 4 loại proposal

## Constitution Check

*GATE trước Phase 0 và được kiểm tra lại sau Phase 1.*

| Nguyên tắc | Trạng thái | Bằng chứng thiết kế |
|---|---|---|
| §1 Scope và optional LLM | PASS | UC-22–24; deterministic mode hoạt động độc lập, LLM không canonical |
| §2 Immutable stack | PASS | Spring Boot 3.3/Java 17/PostgreSQL 18/React 18; ASP.NET artifacts bị loại khỏi phạm vi |
| §3 Layered REST architecture | PASS | Controller/DTO → Service → Repository → Entity; không business logic trong controller |
| §4 Domain invariants | PASS | Tái sử dụng Rule Engine, `TdeeCalculator`, calorie goal fixed offsets và account lifecycle |
| §5 Security/integrity | PASS | Server-side encryption, fingerprint HMAC, SSRF deny policy, redaction, schema + policy validation |
| §6 Code quality | PASS | Package theo domain, constructor injection, TypeScript strict, không Lombok `@Data` cho entity |
| §7 Migration lifecycle | PASS | Chỉ thêm V20–V24; không sửa/xóa V1–V19 |
| §8 Artifact gates | PASS | Entity/state/validation/auth/migration/OpenAPI/test đều có trong model, contracts và tasks |
| §9 Definition of Done | PASS có điều kiện | Gate E phải chạy backend/web tests và chứng minh ≥80% coverage phần mới |
| §10 Git Flow | PASS | Đang ở `feature/intelligent-pt-nutrition`; không commit/finish tự động |

Không có constitution violation cần ngoại lệ. Ba production dependency được xử lý như
deployment gate thay vì hard-code:

1. Chỉ dataset thực phẩm có license/provenance được owner duyệt mới được bật; test dùng fixture.
2. `CalorieSafetyPolicy` fail-closed nếu chưa có policy version/ngưỡng được chuyên gia duyệt.
3. `SecretCipher` không khởi tạo provider feature nếu thiếu master key/key ID hợp lệ; deterministic
   flow vẫn hoạt động.

## Phase 0 — Research Resolution

Các quyết định D01–D12 trong [research.md](./research.md) được chốt như sau:

- **Provider**: port độc lập SDK, adapter đầu tiên OpenAI-compatible; browser không gọi provider.
- **Secrets**: AES-256-GCM, nonce ngẫu nhiên, AAD = owner ID + config ID; fingerprint HMAC-SHA-256.
- **Outbound security**: HTTPS production, cấm userinfo/fragment/private/loopback/link-local/
  multicast/reserved/metadata; resolve toàn bộ A/AAAA; không follow redirect; gắn credential sau
  validation. Adapter phải hỗ trợ pinned validated destination hoặc outbound allow policy tương đương.
- **Resilience defaults**: connect 3s, read 12s/attempt, total 25s, tối đa 3 attempts, retry chỉ
  timeout/429/5xx, full jitter, circuit theo provider config, fallback trước 35s.
- **Structured output**: JSON Schema Draft 2020-12, `additionalProperties: false`, size/depth/
  array/string limits; sau schema là ownership, workout, nutrition, allergy và safety validators.
- **Nutrition source**: chỉ food master nội bộ có `source` + `source_version`; không lấy calorie/
  macro từ LLM. Production seed bị chặn nếu thiếu metadata license đã duyệt.
- **Units**: conversion chuẩn chỉ cho đơn vị vật lý xác minh; `piece/package/scoop` cần conversion
  theo food và variant. Không có conversion thì `needs_input`, không suy đoán.
- **Safety**: policy version hóa và cấu hình; test fixture có boundary rõ. Production không cho
  tạo advice giảm cân nếu policy chưa active hoặc thuộc nhóm guardrail.
- **Idempotency**: hash key + request, unique theo owner/operation, response replay đã sanitize;
  provider call ở ngoài DB transaction, trạng thái không xác định không tự gọi lại gây phí trùng.

Không còn `NEEDS CLARIFICATION` chặn thiết kế. Dataset license, clinical threshold và key
material là deployment inputs bắt buộc, không phải giá trị được suy đoán trong source.

## Phase 1 — Design & Contracts

### Domain boundaries

- `today`: orchestration chỉ đọc từ plan, nutrition, pantry và planning; không sở hữu dữ liệu gốc.
- `pantry`: units/conversions, inventory, immutable movement ledger và meal confirmation.
- `mealplanning`: deterministic planner, plan/items/ingredients, grocery list và validation.
- `ai`: provider config, cipher/fingerprint, SSRF-safe transport, provider port và resilience.
- `planning`: idempotency, request lifecycle, JSON Schema/policy pipeline, proposal/apply/reject.
- Các package `plan`, `nutrition`, `tracking`, `auth` hiện hữu được gọi qua service; không nhân bản
  Rule Engine, TDEE hoặc account middleware.

### Transaction boundaries

1. Pantry mutation: claim idempotency → owner/version check → update quantity → movement → replay result.
2. Meal confirmation: claim → lock pantry theo ID ổn định → validate usage → debit + movement + confirmation.
3. Planning: claim/persist request → deterministic result → optional provider ngoài transaction →
   validate/persist result; config version/revocation được kiểm tra lại trước khi chấp nhận.
4. Proposal acceptance: claim → lock proposal + target → revalidate current state → apply diff →
   increment version → complete idempotency atomically.

### Migration sequence

| Migration | Nội dung |
|---|---|
| `V20__nutrition_safety_idempotency.sql` | Food verification, safety profile/constraints, units/conversions và idempotency |
| `V21__pantry_inventory.sql` | Pantry items/movements; deferred nullable meal FKs được thêm ở V23 |
| `V22__ai_provider_planning.sql` | Provider config, encrypted-secret metadata và planning requests |
| `V23__meal_planning.sql` | Meal plans/items/ingredients/confirmations/grocery lists |
| `V24__plan_proposals.sql` | Proposal, workout-plan version, target/version constraints và indexes |

Chi tiết field, constraint, index, ownership và state transition nằm trong
[data-model.md](./data-model.md). Mọi FK sang schema cũ phải dùng đúng `BIGINT` User/Food/Workout
ID hiện hữu; entity mới dùng UUID. Migration integration test phải chạy toàn bộ V1→V24.

### Interface contracts

- REST contract: [contracts/openapi.yaml](./contracts/openapi.yaml)
- LLM proposal schemas:
  - [contracts/meal-plan-proposal.schema.json](./contracts/meal-plan-proposal.schema.json)
  - [contracts/meal-adjustment.schema.json](./contracts/meal-adjustment.schema.json)
  - [contracts/workout-substitution.schema.json](./contracts/workout-substitution.schema.json)
  - [contracts/workout-progression.schema.json](./contracts/workout-progression.schema.json)
  - [contracts/workout-deload.schema.json](./contracts/workout-deload.schema.json)
  - [contracts/weekly-review.schema.json](./contracts/weekly-review.schema.json)
- End-to-end verification: [quickstart.md](./quickstart.md)

### Post-design Constitution Check

PASS. Contract giữ `/api/v1`, JWT ownership, HTTP 400/401/403/404/409/422/429/503 phù hợp;
secret không có trong response schema; mọi mutation có Bean Validation và endpoint integration test;
OpenAPI, migration và rollback strategy được chỉ rõ. Không phát sinh tech stack hoặc external API
ngoài allowlist constitution 3.0.0.

## Project Structure

### Documentation

```text
specs/020-intelligent-pt-nutrition/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── openapi.yaml
│   ├── meal-plan-proposal.schema.json
│   ├── meal-adjustment.schema.json
│   ├── workout-substitution.schema.json
│   ├── workout-progression.schema.json
│   ├── workout-deload.schema.json
│   └── weekly-review.schema.json
├── checklists/requirements.md
└── tasks.md
```

### Source Code

```text
backend/src/main/java/com/workoutsmart/
├── ai/{config,crypto,provider,service,validation,dto,entity,repository,controller}/
├── pantry/{controller,dto,entity,repository,service}/
├── mealplanning/{controller,dto,entity,repository,service,validation}/
├── planning/{controller,dto,entity,repository,service,validation}/
├── today/{controller,dto,service}/
├── nutrition/                         # reuse FoodItem, NutritionService, TdeeCalculator
├── plan/                              # reuse RuleEngineService and active plan
└── auth/security/                     # reuse JWT/account-status enforcement

backend/src/main/resources/
├── db/migration/V20__...sql → V24__...sql
├── llm-schemas/*.json
└── application.yml                    # env-backed feature/security settings only

backend/src/test/java/com/workoutsmart/
├── ai/{service,provider,validation,controller}/
├── pantry/{service,controller}/
├── mealplanning/{service,validation,controller}/
├── planning/{service,controller}/
└── today/{service,controller}/

web/src/
├── pages/{today,pantry,mealPlanning,intelligentPt}/
├── components/{today,pantry,mealPlanning,intelligentPt}/
├── services/{todayApi,pantryApi,mealPlanningApi,intelligentPtApi}.ts
└── pages/**/__tests__ or colocated *.test.tsx
```

**Structure Decision**: Giữ monorepo Spring Boot + React hiện hữu. Mobile không đổi. Các package
mới tách theo bounded context nhưng vẫn tuân thủ phân lớp trong từng package; shared deterministic
logic được reuse qua service hiện hữu, không tạo project hay backend thứ hai.

## Delivery Phases

1. **Foundation**: dependencies/config, V20–V24, shared idempotency, units, encryption và policy ports.
2. **US1 Today deterministic**: aggregator + responsive Today, không provider.
3. **US2 Pantry/meal plan**: inventory ledger, deterministic planner, grocery, confirmation.
4. **US3 BYOK**: provider CRUD/test, SSRF transport, resilience, strict output validation.
5. **US4 Controlled PT**: proposal diff, safety validators, accept/reject transaction.
6. **US5 Weekly review**: observed/missing/inferred labeling và guarded proposal.
7. **Hardening**: retention/provenance, accessibility, p95 tests, redaction, full regression.

US1 là MVP nhỏ nhất; US2 có thể hoàn tất độc lập với US3. US3 không được merge nếu secret,
SSRF, redaction hoặc fallback tests chưa xanh.

## Complexity Tracking

Không có constitution violation. Số bảng/package lớn phản ánh ba use case đã phê duyệt và được
chia migration/story để review; không bổ sung service hay stack ngoài monorepo hiện hữu.
