# Quickstart Validation — Feature 020

Tài liệu này là checklist chạy/kiểm chứng sau implementation. Nó không chứa credential thật,
không thay thế [OpenAPI contract](./contracts/openapi.yaml) và không hướng dẫn bật provider
production khi dataset/safety policy/master key chưa được duyệt.

## 1. Prerequisites

- Java 17 và Maven 3.9+.
- Node.js tương thích Vite 5/Jest 30; dependencies trong `web/package-lock.json`.
- PostgreSQL 18 cho migration/integration tests (ưu tiên Testcontainers).
- Docker chỉ cần khi chạy PostgreSQL/Testcontainers cục bộ.
- Mock OpenAI-compatible server cho test; HTTP chỉ được phép trong test/development profile.

Không dùng `.env` trong test automation. Test provider cipher phải nhận key fixture từ test
configuration đã sanitize; không dùng key thật và không snapshot request chứa key.

## 2. Static contract checks

Từ repository root:

```powershell
Get-Content specs/020-intelligent-pt-nutrition/contracts/openapi.yaml -Raw | Out-Null
Get-ChildItem specs/020-intelligent-pt-nutrition/contracts/*.schema.json |
  ForEach-Object { Get-Content $_.FullName -Raw | ConvertFrom-Json | Out-Null }
```

Expected:

- OpenAPI file đọc được và không chứa response field `apiKey`, ciphertext hoặc nonce.
- Tất cả JSON Schema parse thành công, có Draft 2020-12, `$id`, `schemaVersion`,
  `proposalType` và `additionalProperties: false` ở mọi object.
- Contract validator/OpenAPI test của backend phải chạy trong Maven test suite.

## 3. Backend verification

```powershell
Set-Location backend
mvn test
```

Expected:

- Flyway chạy sạch từ V1 đến V24 trên PostgreSQL 18 integration profile.
- JaCoCo line coverage phần feature 020 ≥80%.
- Unit tests phủ TDEE/macro policy, nutrition UNKNOWN, unit conversion, allergy/safety,
  secret encryption/fingerprint, SSRF, retry/circuit, schema validation và redaction.
- MockMvc integration tests phủ happy path, validation, unauthenticated, banned/deleted,
  cross-owner, stale version, duplicate idempotency key và policy rejection.

## 4. Web verification

```powershell
Set-Location web
npm test -- --runInBand
npm run lint
npm run build
```

Expected:

- Không test nào đọc/ghi API key từ `localStorage`, `sessionStorage` hoặc IndexedDB.
- Today, pantry, meal plan và provider forms có keyboard navigation, visible focus,
  text error và touch target tối thiểu 44px.
- TypeScript strict build và ESLint pass.

## 5. End-to-end deterministic scenario (US1/US2)

1. Tạo User test đã verify với đầy đủ tuổi, giới tính, cân nặng, chiều cao, activity level,
   goal, fitness level, equipment và calorie goal.
2. Để User không có provider config.
3. Khai báo safety profile/dietary constraints; dữ liệu chưa khai báo phải là UNKNOWN, không
   được mặc định thành “không có”.
4. Seed food fixture có `nutrition_verification_status=VERIFIED`, source/version/license
   metadata test; seed thêm một food UNKNOWN để kiểm tra fail-closed.
5. Gọi `GET /api/v1/today?timezone=Asia/Ho_Chi_Minh`.

Expected:

- HTTP 200, `executionMode=DETERMINISTIC`, workout đến từ active Rule Engine plan.
- TDEE/calorie target dùng five canonical modes hoặc custom offset đã qua safety policy.
- Thiếu field trả `missingInputs`; không có calorie/macro giả.
- CTA bắt đầu workout đạt ≤3 tương tác trên UI.

Tiếp tục:

1. Tạo pantry lot với `Idempotency-Key` mới.
2. Replay cùng key + cùng payload: response giống nhau, chỉ một movement.
3. Replay cùng key + payload khác: HTTP 409.
4. Sinh meal plan một ngày; item dùng `mealNumber` 1..n và ưu tiên lot sắp hết hạn.
5. Food UNKNOWN hoặc conversion thiếu làm plan `NEEDS_INPUT` và total tương ứng là `null`.
6. Grocery list bằng tổng thiếu sau khi phân bổ pantry toàn plan, không dùng trùng lot.
7. Xác nhận PREPARED hai lần cùng idempotency key: pantry chỉ trừ một lần.
8. Xác nhận EATEN: tạo/reuse nutrition log canonical và không debit pantry lần hai.

## 6. BYOK security scenario (US3)

Chạy hoàn toàn với mock provider và test key. Không in payload/header ra console.

1. Tạo provider config qua request body write-only.
2. Kiểm tra response/list/get/log/error/test snapshot không chứa plaintext key, ciphertext,
   nonce, Authorization header hoặc raw provider body.
3. Update không gửi key: fingerprint/ciphertext giữ nguyên. Update có key test mới: thay atomically.
4. Thử loopback/private/link-local/multicast/metadata, mixed DNS result, IPv4-mapped IPv6,
   userinfo và redirect: tất cả bị từ chối trước khi gắn credential.
5. Mock 401/400: không retry, fallback deterministic.
6. Mock timeout/429/5xx: tối đa 3 attempts trong 25 giây; fallback trước 35 giây.
7. Mock JSON malformed/duplicate key/unknown field/oversize/truncated: schema reject, không tạo
   pending proposal từ output đó.
8. Revoke config khi request đang chạy: result bị discard/cancel và flow deterministic còn dùng được.

## 7. Controlled proposal scenario (US4)

1. Tạo PT planning request với candidate exercise IDs do server cấp.
2. Output hợp lệ phải qua schema, ownership, exercise active/equipment, Rule Engine và pain policy.
3. Xác nhận plan chưa đổi khi proposal PENDING hoặc REJECTED.
4. Accept với đúng proposal/target version và idempotency key: apply đúng một lần.
5. Accept với stale `WorkoutPlan.version`: HTTP 409 và yêu cầu refetch.
6. Pain sắc/tăng hoặc safety code nghiêm trọng: chặn progression/load increase, không chẩn đoán,
   trả hướng dẫn tìm trợ giúp phù hợp.

## 8. Weekly review scenario (US5)

1. Seed một tuần có workout, meal logs, body metrics và pantry discard; cố ý thiếu một ngày meal log.
2. Gọi weekly review.
3. Kiểm tra response tách `observed`, `missing`, `inferences`; mỗi inference có evidence keys và
   confidence, không trình bày suy luận như dữ kiện.
4. Candidate proposal vẫn qua cùng schema/policy/apply-confirmation pipeline.

## 9. Performance and failure evidence

- Đo p95 Today deterministic ≤2 giây trên dataset test đã định nghĩa.
- Đo provider planning p95 ≤30 giây và transient fallback ≤35 giây.
- Chạy concurrency test hai request consume cùng pantry version: một thành công, một HTTP 409;
  quantity không âm.
- Chạy redaction scan trên test logs/artifacts bằng canary secret duy nhất; số match phải bằng 0.
- Tắt provider feature/master key: Today/pantry/workout/meal logging vẫn hoạt động, provider API
  fail-closed với error code đã sanitize.

## 10. Gate E exit criteria

- Backend/web test, lint và build đều xanh.
- Coverage ≥80% cho module thay đổi.
- OpenAPI và JSON Schema contract tests xanh.
- PostgreSQL 18 migration test V1→V24 và rollback-by-forward strategy được review.
- Independent reviewer không còn CRITICAL/HIGH chưa giải quyết.
- Không `git flow feature finish`, push, publish hoặc deploy trong quickstart này.
