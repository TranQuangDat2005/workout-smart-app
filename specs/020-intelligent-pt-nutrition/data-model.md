# Data Model — Intelligent PT, Pantry & Meal Planning

**Feature:** 020-intelligent-pt-nutrition  
**Use cases:** UC-22, UC-23, UC-24  
**Database:** PostgreSQL 18  
**Backend:** Spring Boot 3.3 / Hibernate 6 / Spring Data JPA  
**Status:** Proposed — Technical Design  
**Migration baseline:** V19  
**Design:** Deterministic-first, optional LLM BYOK

## 1\. Nguyên tắc thiết kế

1. Rule Engine v1 là nguồn canonical cho workout plan. TDEE, calorie target và nutrition được tính bằng deterministic calculator.
2. LLM chỉ tạo giải thích và proposal. Mọi output phải qua JSON Schema và policy validators trước khi lưu.
3. Mỗi bản ghi thuộc User phải được kiểm tra ownership ở backend.
4. Pantry sử dụng optimistic locking và idempotency. Không dùng Last-Write-Wins cho tồn kho.
5. API key được mã hóa bằng AES-256-GCM. Database không lưu plaintext secret.
6. Nutrition và unit conversion chỉ sử dụng dữ liệu có nguồn xác minh.
7. Meal plan lưu snapshot nhằm bảo toàn dữ liệu khi food master thay đổi hoặc soft-delete.
8. Proposal không được tự động thay đổi active plan.
9. Migration chỉ bổ sung phiên bản mới, bắt đầu từ V20.
10. Trạng thái UNKNOWN phải khác dữ liệu bằng 0 hoặc NONE_DECLARED; planner fail-closed khi
    thiếu nutrition, allergy hoặc safety policy cần thiết.

## 2\. Quy ước dữ liệu

| Thành phần | Quy ước |
| --- | --- |
| Primary key bảng mới | UUID, PostgreSQL 18 uuidv7() |
| User reference | owner\_id, cùng kiểu vật lý với khóa chính User hiện hữu |
| Existing food reference | food\_id, cùng kiểu khóa chính food hiện hữu |
| Existing workout reference | workout\_plan\_id, cùng kiểu khóa chính workout plan hiện hữu |
| Quantity | NUMERIC(18,6) |
| Calories | NUMERIC(12,2) |
| Protein, carbohydrate, fat | NUMERIC(12,3) |
| Timestamp | TIMESTAMPTZ, lưu UTC |
| Calendar date | DATE, theo timezone của User |
| Timezone | VARCHAR(64), IANA timezone |
| Status | VARCHAR(32) + CHECK |
| Structured metadata | JSONB, schema được kiểm tra ở application layer |
| Optimistic lock | version BIGINT NOT NULL DEFAULT 0 |
| Audit timestamps | created\_at, updated\_at |

**Tương thích schema hiện hữu:** Kiểu vật lý và tên bảng của User, food, workout plan, nutrition summary phải đối chiếu migration hiện hữu khi triển khai. Không tạo bảng master trùng lặp.

Mọi bảng sở hữu bởi User sử dụng owner\_id NOT NULL. Foreign key giữa các bảng cùng owner phải bảo vệ tính nhất quán ownership bằng khóa ghép (owner\_id, id).

## 2A\. Mở rộng entity hiện hữu — FoodItem

**Table:** food\_items (ALTER append-only trong V20)

| Field mới | Type | Constraint |
| --- | --- | --- |
| nutrition\_verification\_status | VARCHAR(24) | NOT NULL, DEFAULT UNKNOWN |
| nutrition\_source\_version | VARCHAR(64) | nullable |
| nutrition\_verified\_at | TIMESTAMPTZ | nullable |

**Verification status:** UNKNOWN, VERIFIED, REJECTED.

Các cột nutrition số hiện hữu có thể chứa 0 hợp lệ hoặc default lịch sử, vì vậy planner chỉ
được sử dụng calories/macro khi status = VERIFIED và source/version hợp lệ. V20 không tự đánh
dấu dữ liệu cũ là VERIFIED; backfill phải dựa trên dataset manifest đã được owner duyệt. Food
UNKNOWN/REJECTED vẫn có thể hiển thị trong lịch sử nhưng khiến planning trả `needs_input`.

## 2B\. Entity — UserSafetyProfile

**Table:** user\_safety\_profiles

| Field | Type | Constraint |
| --- | --- | --- |
| owner\_id | Existing User PK | PK, FK, NOT NULL |
| pregnancy\_state | VARCHAR(24) | NOT NULL, DEFAULT UNKNOWN |
| eating\_disorder\_state | VARCHAR(24) | NOT NULL, DEFAULT UNKNOWN |
| safety\_policy\_version | VARCHAR(64) | nullable |
| consented\_at | TIMESTAMPTZ | nullable |
| version | BIGINT | NOT NULL, DEFAULT 0 |
| created\_at | TIMESTAMPTZ | NOT NULL |
| updated\_at | TIMESTAMPTZ | NOT NULL |

**States:** UNKNOWN, NONE\_DECLARED, USER\_DECLARED. Dữ liệu này là self-declared safety input,
không phải chẩn đoán. Minor status được suy ra từ `users.age`; thiếu tuổi là UNKNOWN. Nếu profile
hoặc policy version thiếu, hệ thống chỉ cho guidance chung/maintain và chặn aggressive calorie
advice. API không công khai profile này cho User khác hoặc Admin thông thường.

## 2C\. Entity — DietaryConstraint

**Table:** dietary\_constraints

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| constraint\_type | VARCHAR(24) | NOT NULL |
| food\_id | Existing Food PK | FK, nullable |
| label | VARCHAR(255) | NOT NULL |
| severity | VARCHAR(24) | NOT NULL, DEFAULT UNKNOWN |
| source | VARCHAR(24) | NOT NULL, DEFAULT USER_DECLARED |
| is\_active | BOOLEAN | NOT NULL, DEFAULT TRUE |
| version | BIGINT | NOT NULL, DEFAULT 0 |
| created\_at | TIMESTAMPTZ | NOT NULL |
| updated\_at | TIMESTAMPTZ | NOT NULL |

**Constraint types:** ALLERGY, DIETARY_PATTERN, EXCLUDED_FOOD.

Tên không map được sang food master vẫn được giữ làm label nhưng mọi ingredient có khả năng
khớp phải bị loại/fail-closed cho đến khi User xác nhận. Severity UNKNOWN không được coi là an
toàn. Check-in RPE/đau là input theo từng PlanningRequest, có schema/version, giữ tối đa 7 ngày
trong sanitized input snapshot và không được dùng để chẩn đoán.

## 3\. Entity — NutritionUnit

**Table:** nutrition\_units

| Field | Type | Constraint |
| --- | --- | --- |
| code | VARCHAR(16) | PK |
| display\_name | VARCHAR(64) | NOT NULL |
| dimension | VARCHAR(16) | NOT NULL |
| to\_base\_factor | NUMERIC(18,9) | \> 0 |
| base\_unit\_code | VARCHAR(16) | FK self, nullable |
| is\_active | BOOLEAN | DEFAULT TRUE |

**Supported dimensions:** MASS, VOLUME, COUNT, PACKAGE.

**Base units:** g, ml, count, package.

**Relationships:** Referenced by PantryItem, FoodUnitConversion, MealPlanIngredient và GroceryListItem.

**Constraints:**

- Conversion trong cùng dimension chỉ hợp lệ khi có factor xác định.
- Conversion giữa các dimension cần FoodUnitConversion được xác minh.
- Không tự suy đoán count ↔ g, package ↔ g hoặc ml ↔ g.
- Unit đã được tham chiếu không được xóa vật lý.

## 4\. Entity — FoodUnitConversion

**Table:** food\_unit\_conversions

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| food\_id | Existing Food PK | FK, NOT NULL |
| owner\_id | Existing User PK | FK, nullable |
| from\_unit\_code | VARCHAR(16) | FK nutrition\_units |
| to\_unit\_code | VARCHAR(16) | FK nutrition\_units |
| conversion\_factor | NUMERIC(18,9) | \> 0 |
| package\_variant | VARCHAR(128) | nullable |
| source\_type | VARCHAR(32) | NOT NULL |
| source\_reference | VARCHAR(255) | nullable |
| source\_version | VARCHAR(64) | NOT NULL |
| verified\_at | TIMESTAMPTZ | NOT NULL |
| is\_active | BOOLEAN | DEFAULT TRUE |

**Unique:** (food\_id, owner\_id, from\_unit\_code, to\_unit\_code, package\_variant, source\_version) với NULLS NOT DISTINCT.

**Indexes:** (food\_id, is\_active), (owner\_id, food\_id).

**Ownership:** owner\_id IS NULL dành cho conversion hệ thống. Conversion của custom food thuộc owner tương ứng.

**Rules:**

- Conversion factor là lượng to\_unit tương ứng với một from\_unit.
- Conversion qua density hoặc package size phải có nguồn xác minh.
- Thay đổi factor tạo revision mới để lịch sử giữ nguyên giá trị.
- Không tìm thấy conversion hợp lệ thì trả needs\_input.

## 5\. Entity — PantryItem

**Table:** pantry\_items

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| food\_id | Existing Food PK | FK, nullable |
| food\_name\_snapshot | VARCHAR(255) | NOT NULL |
| quantity | NUMERIC(18,6) | \>= 0 |
| unit\_code | VARCHAR(16) | FK, NOT NULL |
| storage\_location | VARCHAR(32) | NOT NULL |
| expires\_on | DATE | nullable |
| timezone | VARCHAR(64) | NOT NULL |
| is\_leftover | BOOLEAN | DEFAULT FALSE |
| notes | VARCHAR(500) | nullable |
| version | BIGINT | NOT NULL, DEFAULT 0 |
| created\_at | TIMESTAMPTZ | NOT NULL |
| updated\_at | TIMESTAMPTZ | NOT NULL |
| deleted\_at | TIMESTAMPTZ | nullable |

**Storage locations:** PANTRY, FRIDGE, FREEZER, OTHER.

**Indexes:**

- (owner\_id, expires\_on) WHERE deleted\_at IS NULL
- (owner\_id, food\_id) WHERE deleted\_at IS NULL
- (owner\_id, updated\_at DESC)

**Relationship:** User 1:N PantryItem. Food 1:N PantryItem.

**Rules:**

- Khi tạo, quantity > 0. Sau tiêu thụ, quantity = 0 hợp lệ.
- Mỗi lot có hạn dùng riêng, không gộp tự động các lot khác hạn.
- Expiry được đánh giá theo local date và timezone đã lưu.
- Planner ưu tiên lot còn an toàn có hạn dùng sớm nhất.
- Không được tiêu thụ vượt quantity hiện tại.

## 6\. Entity — PantryMovement

**Table:** pantry\_movements

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| pantry\_item\_id | UUID | FK, NOT NULL |
| idempotency\_record\_id | UUID | FK, NOT NULL |
| confirmation\_id | UUID | FK, nullable |
| meal\_ingredient\_id | UUID | FK, nullable |
| movement\_type | VARCHAR(24) | NOT NULL |
| quantity\_delta | NUMERIC(18,6) | != 0 |
| unit\_code\_snapshot | VARCHAR(16) | NOT NULL |
| quantity\_before | NUMERIC(18,6) | \>= 0 |
| quantity\_after | NUMERIC(18,6) | \>= 0 |
| created\_at | TIMESTAMPTZ | NOT NULL |

**Movement types:** ADD, ADJUST, CONSUME, DISCARD.

**Indexes:** (owner\_id, pantry\_item\_id, created\_at DESC), (owner\_id, confirmation\_id).

**Constraints:**

- quantity\_after = quantity\_before + quantity\_delta.
- Movement là ledger immutable.
- Mỗi ingredient/pantry allocation trong một confirmation chỉ được ghi một lần bằng unique constraint.
- Pantry update và movement insert phải commit trong cùng transaction.

## 7\. Entity — AiProviderConfig

**Table:** ai\_provider\_configs

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| provider\_type | VARCHAR(32) | NOT NULL |
| base\_url | VARCHAR(2048) | NOT NULL |
| model\_identifier | VARCHAR(255) | NOT NULL |
| secret\_ciphertext | BYTEA | nullable khi revoked |
| secret\_nonce | BYTEA | 12 bytes |
| key\_id | VARCHAR(128) | nullable khi revoked |
| secret\_fingerprint | VARCHAR(32) | nullable |
| fingerprint\_key\_id | VARCHAR(128) | nullable |
| capabilities | JSONB | NOT NULL |
| connection\_status | VARCHAR(24) | NOT NULL |
| last\_tested\_at | TIMESTAMPTZ | nullable |
| last\_error\_code | VARCHAR(64) | nullable |
| is\_enabled | BOOLEAN | DEFAULT TRUE |
| version | BIGINT | DEFAULT 0 |
| created\_at | TIMESTAMPTZ | NOT NULL |
| updated\_at | TIMESTAMPTZ | NOT NULL |
| deleted\_at | TIMESTAMPTZ | nullable |

**Provider type ban đầu:** OPENAI\_COMPATIBLE.

**Connection status:** UNTESTED, HEALTHY, DEGRADED, INVALID, REVOKED.

**Indexes:** (owner\_id, is\_enabled) WHERE deleted\_at IS NULL, (owner\_id, connection\_status).

**Unique partial index (v1):** (owner\_id) WHERE is\_enabled = TRUE AND deleted\_at IS NULL.
Feature 020 chỉ cho một provider config enabled mỗi User; enable config mới phải atomically disable
config cũ để tránh chọn provider mơ hồ.

**Security constraints:**

- Secret dùng AES-256-GCM với nonce ngẫu nhiên, authentication tag nằm trong ciphertext.
- AAD được tái tạo từ owner\_id + config\_id.
- key\_id tham chiếu encryption key bên ngoài database.
- Fingerprint là HMAC-SHA-256 đã rút gọn, sử dụng khóa riêng.
- Key mới thay thế atomically, cập nhật metadata và version.
- Không gửi key mới khi update thì giữ ciphertext hiện tại.
- Revocation xóa ciphertext, nonce và key reference khỏi bản ghi.
- Không lưu plaintext, prompt nhạy cảm hoặc credential trong JSONB.
- URL phải được chuẩn hóa và vượt qua HTTPS/SSRF policy trước khi lưu.
- Provider bị thay đổi hoặc revoked phải làm mất hiệu lực kết quả request đang chạy.

## 8\. Entity — IdempotencyRecord

**Table:** idempotency\_records

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| operation\_type | VARCHAR(48) | NOT NULL |
| key\_hash | BYTEA | NOT NULL, SHA-256 |
| request\_hash | BYTEA | NOT NULL, SHA-256 |
| status | VARCHAR(24) | NOT NULL |
| response\_status | SMALLINT | nullable |
| response\_snapshot | JSONB | nullable, sanitized |
| lease\_expires\_at | TIMESTAMPTZ | nullable |
| created\_at | TIMESTAMPTZ | NOT NULL |
| completed\_at | TIMESTAMPTZ | nullable |
| expires\_at | TIMESTAMPTZ | NOT NULL |

**Unique:** (owner\_id, operation\_type, key\_hash).

**Indexes:** (status, lease\_expires\_at), (expires\_at).

**Status:** PROCESSING, SUCCEEDED, FAILED, UNKNOWN.

**Rules:**

- Cùng key và request hash trả lại kết quả hiện có.
- Cùng key nhưng khác request hash trả HTTP 409.
- Claim operation bằng unique constraint và row-level locking.
- Pantry mutation, movement và kết quả idempotency commit atomically.
- Provider request chạy ngoài database transaction.
- Request đang xử lý được truy vấn lại theo record hiện có.
- Attempt có kết quả provider không xác định chuyển UNKNOWN hoặc fallback an toàn để tránh tự động gọi lại gây tính phí trùng.
- Snapshot không chứa key, JWT, raw prompt hoặc PII không cần thiết.

## 9\. Entity — PlanningRequest

**Table:** planning\_requests

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| idempotency\_record\_id | UUID | FK, UNIQUE |
| provider\_config\_id | UUID | FK, nullable |
| provider\_config\_version | BIGINT | nullable |
| request\_type | VARCHAR(32) | NOT NULL |
| input\_hash | BYTEA | NOT NULL |
| input\_snapshot | JSONB | sanitized |
| target\_date | DATE | nullable |
| timezone | VARCHAR(64) | NOT NULL |
| status | VARCHAR(24) | NOT NULL |
| execution\_mode | VARCHAR(24) | NOT NULL |
| retry\_count | SMALLINT | DEFAULT 0 |
| correlation\_id | UUID | NOT NULL |
| provider\_type\_snapshot | VARCHAR(32) | nullable |
| model\_snapshot | VARCHAR(255) | nullable |
| prompt\_template\_version | VARCHAR(64) | nullable |
| rule\_version | VARCHAR(64) | NOT NULL |
| validator\_version | VARCHAR(64) | NOT NULL |
| nutrition\_source\_version | VARCHAR(64) | nullable |
| failure\_code | VARCHAR(64) | nullable |
| fallback\_reason | VARCHAR(64) | nullable |
| input\_tokens | INTEGER | nullable |
| output\_tokens | INTEGER | nullable |
| started\_at | TIMESTAMPTZ | nullable |
| completed\_at | TIMESTAMPTZ | nullable |
| version | BIGINT | DEFAULT 0 |
| created\_at | TIMESTAMPTZ | NOT NULL |
| updated\_at | TIMESTAMPTZ | NOT NULL |

**Request types:** MEAL\_PLAN, PT\_PROPOSAL, WEEKLY\_REVIEW.

**Execution modes:** DETERMINISTIC, LLM, FALLBACK.

**Indexes:** (owner\_id, created\_at DESC), (owner\_id, status), (correlation\_id).

**States:** QUEUED → RUNNING → COMPLETED | DEGRADED | NEEDS\_INPUT | FAILED | CANCELLED.

**Rules:** Provider version và trạng thái phải được kiểm tra lại trước khi chấp nhận kết quả. Timeout, validation failure hoặc revoked provider kích hoạt fallback khi deterministic result hợp lệ.

## 10\. Entity — MealPlan

**Table:** meal\_plans

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| planning\_request\_id | UUID | FK, nullable |
| start\_date | DATE | NOT NULL |
| end\_date | DATE | NOT NULL, >= start\_date |
| timezone | VARCHAR(64) | NOT NULL |
| calorie\_target | NUMERIC(12,2) | nullable |
| protein\_target | NUMERIC(12,3) | nullable |
| carb\_target | NUMERIC(12,3) | nullable |
| fat\_target | NUMERIC(12,3) | nullable |
| total\_kcal | NUMERIC(12,2) | nullable |
| total\_protein | NUMERIC(12,3) | nullable |
| total\_carbs | NUMERIC(12,3) | nullable |
| total\_fat | NUMERIC(12,3) | nullable |
| nutrition\_status | VARCHAR(24) | NOT NULL |
| validation\_status | VARCHAR(24) | NOT NULL |
| status | VARCHAR(24) | NOT NULL |
| calculator\_version | VARCHAR(64) | NOT NULL |
| macro\_policy\_version | VARCHAR(64) | NOT NULL |
| safety\_policy\_version | VARCHAR(64) | NOT NULL |
| source\_version | VARCHAR(64) | NOT NULL |
| version | BIGINT | DEFAULT 0 |
| created\_at | TIMESTAMPTZ | NOT NULL |
| updated\_at | TIMESTAMPTZ | NOT NULL |

**Exclusion/uniqueness:** một User không có hai plan ACTIVE có date range giao nhau. MVP feature
020 tạo plan một ngày (`start_date = end_date`), nhưng schema giữ range canonical của General Spec.

**States:** DRAFT → NEEDS\_INPUT | VALIDATED → ACTIVE → ARCHIVED.

**Rules:** Tổng nutrition chỉ được công bố khi đầy đủ dữ liệu xác minh. Plan NEEDS\_INPUT không được active. Xác nhận active phải idempotent.

## 11\. Entity — MealPlanItem

**Table:** meal\_plan\_items

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| meal\_plan\_id | UUID | FK, NOT NULL |
| plan\_date | DATE | NOT NULL, within parent range |
| meal\_number | SMALLINT | NOT NULL, >= 1 |
| meal\_label | VARCHAR(64) | nullable |
| ordinal | SMALLINT | NOT NULL |
| recipe\_name\_snapshot | VARCHAR(255) | NOT NULL |
| serving\_quantity | NUMERIC(18,6) | \> 0 |
| serving\_unit | VARCHAR(16) | FK |
| prep\_minutes | SMALLINT | \>= 0 |
| estimated\_cost | NUMERIC(12,2) | nullable |
| calories | NUMERIC(12,2) | nullable |
| protein | NUMERIC(12,3) | nullable |
| carbs | NUMERIC(12,3) | nullable |
| fat | NUMERIC(12,3) | nullable |
| nutrition\_status | VARCHAR(24) | NOT NULL |
| status | VARCHAR(24) | NOT NULL |
| version | BIGINT | DEFAULT 0 |

**Unique:** (meal\_plan\_id, plan\_date, meal\_number, ordinal).

`meal_number` giữ quy tắc canonical Bữa 1..n. `meal_label` chỉ là nhãn trình bày tùy chọn,
không thay thế số bữa và không giới hạn ở breakfast/lunch/dinner/snack.

**States:** PLANNED → PREPARED → EATEN, PLANNED → EATEN, PLANNED → SKIPPED.

**Rule:** Pantry chỉ bị trừ tại lần xác nhận chuẩn bị hoặc ăn đầu tiên.

## 12\. Entity — MealPlanIngredient

**Table:** meal\_plan\_ingredients

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| meal\_plan\_item\_id | UUID | FK, NOT NULL |
| food\_id | Existing Food PK | FK, nullable |
| food\_name\_snapshot | VARCHAR(255) | NOT NULL |
| required\_quantity | NUMERIC(18,6) | \> 0 |
| unit\_code | VARCHAR(16) | FK |
| conversion\_id | UUID | FK, nullable |
| nutrition\_source | VARCHAR(128) | nullable |
| nutrition\_source\_version | VARCHAR(64) | nullable |
| calories\_snapshot | NUMERIC(12,2) | nullable |
| protein\_snapshot | NUMERIC(12,3) | nullable |
| carbs\_snapshot | NUMERIC(12,3) | nullable |
| fat\_snapshot | NUMERIC(12,3) | nullable |
| validation\_status | VARCHAR(24) | NOT NULL |

**Indexes:** (meal\_plan\_item\_id), (owner\_id, food\_id).

**Rules:** Mỗi ingredient giữ nutrition và conversion snapshot. Thiếu dữ liệu chuyển NEEDS\_INPUT. Allergy, excluded food và dietary policy phải được xác minh trước khi plan active.

## 13\. Entity — MealConfirmation

**Table:** meal\_confirmations

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| meal\_plan\_item\_id | UUID | FK, NOT NULL |
| idempotency\_record\_id | UUID | FK, UNIQUE |
| confirmation\_type | VARCHAR(16) | NOT NULL |
| usage\_snapshot | JSONB | NOT NULL |
| meal\_log\_id | Existing MealLog PK | FK, nullable |
| confirmed\_at | TIMESTAMPTZ | NOT NULL |

**Unique:** (owner\_id, meal\_plan\_item\_id) cho lần debit pantry đầu tiên.

**Confirmation types:** PREPARED, EATEN.

**Rules:**

- Snapshot chứa ingredient, pantry lot, quantity và conversion đã xác minh.
- Khi xác nhận, khóa pantry rows theo thứ tự ID ổn định để giảm deadlock.
- Kiểm tra lại tồn kho và version trước khi trừ.
- Insert confirmation, pantry movements và cập nhật quantity trong cùng transaction.
- Việc đánh dấu EATEN sau PREPARED không trừ tồn kho lần nữa.
- Xác nhận EATEN tạo hoặc reuse `meal_logs`/`meal_entries` theo cùng idempotency record, rồi gắn
  `meal_log_id`; transaction chỉ hoàn tất khi pantry debit và nutrition log nhất quán.

## 14\. Entity — GroceryList

**Table:** grocery\_lists

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| meal\_plan\_id | UUID | FK, UNIQUE |
| status | VARCHAR(24) | NOT NULL |
| calculated\_at | TIMESTAMPTZ | NOT NULL |
| version | BIGINT | DEFAULT 0 |

**States:** DRAFT, READY, NEEDS\_INPUT, COMPLETED.

## 15\. Entity — GroceryListItem

**Table:** grocery\_list\_items

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| grocery\_list\_id | UUID | FK, NOT NULL |
| food\_id | Existing Food PK | FK, nullable |
| food\_name\_snapshot | VARCHAR(255) | NOT NULL |
| required\_quantity | NUMERIC(18,6) | \> 0 |
| available\_quantity | NUMERIC(18,6) | nullable |
| missing\_quantity | NUMERIC(18,6) | nullable |
| unit\_code | VARCHAR(16) | FK |
| conversion\_status | VARCHAR(24) | NOT NULL |
| purchased | BOOLEAN | DEFAULT FALSE |

**Indexes:** (grocery\_list\_id), (owner\_id, purchased).

**Rules:**

- missing\_quantity = MAX(required\_quantity - available\_quantity, 0).
- Tính shortage sau khi gộp nhu cầu của toàn meal plan, tránh sử dụng trùng pantry.
- Conversion thiếu thì missing\_quantity = NULL và trạng thái NEEDS\_INPUT.
- Grocery list là snapshot. Khi plan hoặc pantry thay đổi, tính lại dưới revision mới.

## 16\. Entity — PlanProposal

**Table:** plan\_proposals

| Field | Type | Constraint |
| --- | --- | --- |
| id | UUID | PK |
| owner\_id | Existing User PK | FK, NOT NULL |
| planning\_request\_id | UUID | FK, NOT NULL |
| proposal\_type | VARCHAR(32) | NOT NULL |
| target\_meal\_plan\_id | UUID | FK, nullable |
| target\_workout\_plan\_id | Existing Workout PK | FK, nullable |
| target\_version | BIGINT | NOT NULL |
| source\_type | VARCHAR(24) | NOT NULL |
| schema\_version | VARCHAR(64) | NOT NULL |
| proposed\_diff | JSONB | NOT NULL |
| reason | TEXT | NOT NULL |
| source\_metadata | JSONB | sanitized |
| validation\_status | VARCHAR(24) | NOT NULL |
| status | VARCHAR(24) | NOT NULL |
| rejection\_reason\_code | VARCHAR(64) | nullable |
| expires\_at | TIMESTAMPTZ | NOT NULL |
| decided\_at | TIMESTAMPTZ | nullable |
| version | BIGINT | DEFAULT 0 |
| created\_at | TIMESTAMPTZ | NOT NULL |
| updated\_at | TIMESTAMPTZ | NOT NULL |

**Proposal types:** WORKOUT\_SUBSTITUTION, PROGRESSION, DELOAD, MEAL\_ADJUSTMENT.

**Source types:** DETERMINISTIC, LLM.

**Indexes:** (owner\_id, status, created\_at DESC), (owner\_id, expires\_at).

**Constraints:**

- Chính xác một target FK được cung cấp theo proposal type.
- proposed\_diff phải đạt JSON Schema và policy validation.
- Không lưu API key, raw prompt hoặc dữ liệu y tế không cần thiết.
- Proposal chỉ chuyển PENDING sau khi validation thành công.

**States:** PENDING → ACCEPTED | REJECTED | EXPIRED | CANCELLED.

**Apply transaction:**

1. Xác minh owner, target version, trạng thái proposal và expiry.
2. Chạy lại deterministic validators với dữ liệu hiện tại.
3. Lock target và proposal.
4. Áp dụng diff vào canonical target.
5. Cập nhật version và đánh dấu proposal ACCEPTED.
6. Commit atomically và lưu kết quả idempotency.

## 17\. Ownership và Referential Integrity

- User sở hữu ProviderConfig, PantryItem, PlanningRequest, MealPlan, GroceryList, PlanProposal và IdempotencyRecord.
- Các entity con kế thừa owner từ parent.
- Mỗi bảng thuộc User có UNIQUE(owner\_id, id) phục vụ composite foreign key.
- Composite FK ngăn liên kết dữ liệu của hai User khác nhau.
- Backend luôn truy vấn theo owner\_id lấy từ JWT đã xác thực.
- Admin không được giải mã hoặc truy xuất plaintext provider secret.
- Account ban hoặc soft-delete bị middleware chặn theo quy tắc canonical.
- Food soft-delete không làm mất nutrition và food name snapshot.
- Không cascade-delete dữ liệu lịch sử khi xóa food master.

## 18\. Concurrency và Transaction Boundaries

**Pantry mutation:** Idempotency claim → kiểm tra owner/version → update quantity → insert movement → lưu replay result → commit.

**Meal confirmation:** Idempotency claim → lock pantry → xác minh usage snapshot → trừ inventory → insert confirmation/movements → commit.

**Planning:** Claim request → deterministic calculation → optional provider call → schema/policy validation → persist result → complete request.

**Proposal acceptance:** Claim idempotency → lock proposal/target → revalidate → apply diff → update versions → commit.

**Optimistic locking:** Áp dụng @Version cho PantryItem, AiProviderConfig, PlanningRequest,
MealPlan, MealPlanItem, GroceryList, PlanProposal và WorkoutPlan. V24 bổ sung cột `version` cho
`workout_plans` hiện hữu trước khi cho phép apply workout proposal.

Version conflict trả HTTP 409\. Client phải refetch trước khi retry bằng request mới.

## 19\. Retention và Provenance

| Data | Retention |
| --- | --- |
| Provider plaintext secret | Không lưu |
| Provider encrypted secret | Đến khi revoke/delete |
| Pantry movements | Theo chính sách audit và account retention |
| Detailed meal history | 14 ngày theo retention canonical |
| Older meal history | Chỉ giữ daily aggregates canonical |
| Planning input snapshot | 7 ngày |
| Planning metadata/provenance | 90 ngày, cấu hình được |
| Idempotency replay data | 30 ngày |
| Confirmation identity | Giữ tối thiểu bằng thời hạn chống duplicate của meal history |
| Proposal details | 90 ngày sau quyết định |
| Deleted account | Soft-delete 30 ngày trước hard-delete |

**Provenance tối thiểu:** Provider type, model, template version, rule version, nutrition source version, validator version, outcome, timestamps và correlation ID.

**Daily aggregates:** Tái sử dụng nutrition summary canonical từ schema hiện hữu. Không tạo bảng tổng kết trùng lặp.

Retention job phải giữ referential integrity và không xóa record còn cần thiết để bảo đảm idempotency.

## 20\. Migration Strategy

Danh sách migration hiện có đã được kiểm tra đến V19\_\_social\_feed.sql.

Các migration đề xuất:

| Migration | Nội dung |
| --- | --- |
| V20\_\_nutrition\_safety\_idempotency.sql | Food verification, safety profile, dietary constraints, units, conversions, idempotency records |
| V21\_\_pantry\_inventory.sql | Pantry items và movements; confirmation/ingredient FK nullable được thêm ở V23 |
| V22\_\_ai\_provider\_planning.sql | Provider config, encrypted secret metadata, planning requests |
| V23\_\_meal\_planning.sql | Meal plans, items, ingredients, confirmations, grocery |
| V24\_\_plan\_proposals.sql | Proposal, workout plan version, target constraints, indexes |

**Append-only rules:**

- Không sửa hoặc xóa V1–V19.
- Migration mới phải idempotent về logic triển khai và có kiểm tra dữ liệu.
- Foreign key tới schema cũ phải dùng đúng tên bảng và kiểu PK thực tế.
- Thêm constraint/index theo từng bước tương thích rolling deployment.
- Với bảng lớn, dùng NOT VALID rồi VALIDATE CONSTRAINT khi phù hợp.
- Index concurrent cần migration Flyway không chạy trong transaction.

## 21\. Compatibility và Rollback

**Expand:** Tạo bảng mới, nullable fields cần thiết và indexes. Backend cũ tiếp tục hoạt động.

**Deploy:** Bật feature bằng cấu hình. Luồng deterministic có thể chạy độc lập với provider.

**Contract:** Sau khi backfill và xác minh dữ liệu, bổ sung constraint chặt hơn bằng migration mới.

**Application rollback:** Tắt feature 020, triển khai lại backend tương thích và giữ nguyên schema bổ sung.

**Database recovery:** Dùng migration sửa tiến V25+ hoặc restore backup/PITR khi có sự cố nghiêm trọng. Không sửa migration đã áp dụng.

**Secret rotation:** Re-encrypt bằng key mới theo batch, cập nhật key\_id atomically và giữ khả năng giải mã bằng key cũ cho đến khi hoàn tất chuyển đổi.

## 22\. Production Invariants

1. Không có plaintext API key trong database, response hoặc log.
2. Không có pantry quantity âm.
3. Không có pantry debit lặp trong cùng confirmation.
4. Không có active meal plan chưa qua validation.
5. Không có nutrition total được trình bày là đầy đủ khi dữ liệu còn thiếu.
6. Không có proposal thay đổi canonical plan trước xác nhận của User.
7. Không có liên kết dữ liệu cross-user.
8. Không có LLM output chưa qua schema và policy validation được áp dụng.
9. Provider failure không làm mất deterministic result hợp lệ.
10. Mọi thay đổi quan trọng đều có version, provenance và transaction boundary rõ ràng.
11. Food nutrition UNKNOWN không được tính như zero hoặc đưa vào tổng hoàn chỉnh.
12. Meal EATEN không được trừ pantry mà thiếu nutrition log canonical, hoặc ngược lại.
