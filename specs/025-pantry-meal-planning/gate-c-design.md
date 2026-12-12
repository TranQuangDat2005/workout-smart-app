# Feature 025 — Gate C architecture

**Ngày:** 2026-11-23 · **Decision: PASS (design)**

## Locked contracts

- DailyMealPlan canonical; Week/Month aggregate only. ConsumptionEvent/PantryMovement append-only.
- Rust/SQLite relational authoritative sau single-write cutover; không dual-authoritative writes.
- Canonical units: mass/nutrients `INTEGER mg`, energy `INTEGER milli-kcal`, macro `INTEGER basis points` (100%=10000); Rust `i128` intermediate, round-half-away-from-zero.
- Target = confirmed TDEE + confirmed adjustment; P/C/F bp sum 10000; 4/4/9 chỉ quy đổi target macro, không thay verified food calories.
- Forecast = Eaten + effective remaining planned. Partial trừ matched allocation; replacement/completed/skipped làm remaining component/bữa bằng 0; additional/unplanned không chiếm planned allocation.
- Canonical JCS payload (NFC, no float) + SHA-256. Receipt lookup trước revision/stock; same key/hash trả receipt, khác hash conflict.
- Atomic transaction: validate → canonical records → conditional pantry update → movement → projections → sync outbox → receipt → commit.

## Migrations

- **015:** `f025_food`, immutable `f025_food_version`, unit conversion, pantry item, TargetRevision, daily plan/meal/component/state events.
- **016:** consumption stream/event/eaten component, pantry movement, mutation receipt.
- **017:** eaten/daily projections, daily metrics, sync inbox/outbox, source map, cutover state.
- Bắt buộc FK/RESTRICT, unique daily plan, nonnegative stock, unique stream sequence/receipt/device sequence và indexes theo date/history/outbox.

## IPC/errors

Commands prefix `f025_`: food list/upsert/archive; pantry read/adjust; daily workspace/period; plan/meal/state; record/correct/reverse/history; target get/set; proposal preview. Mutation envelope gồm operation/idempotency/payload version/expected revision/profile/payload. Errors: validation, needs_input, not_found, revision/idempotency conflict, insufficient_stock, policy_violation, persistence/sync, unsupported payload.

## Cutover

Backfill deterministic từ V2 `app_document`; giữ stable ID hoặc UUIDv5 source path; source map giúp rerun. Reconcile counts, IDs, quantities, planned/eaten totals, dates, targets, expiry metadata và hashes. Mismatch giữ legacy mode. Không hồi sinh V1 importer; giữ migration 010. Sau relational mutation đầu tiên chỉ forward recovery/replay, không downgrade/xóa lịch sử.

## Ownership/dependency

Persistence sở hữu migrations 015–017 và `feature025/persistence/**`; Food/Pantry/Macro/Meal/Analytics sở hữu module riêng; UI sở hữu `features/nutrition025/**`. Coordinator duy nhất sửa shared IPC/types/client/App/CSS/spec/journal. D0 → D1/D3 → D2/D4 → D5 → D6 → D7 → D8 → E.

Coverage module mới ≥80%; fresh/rerun/014-upgrade, retry/hash, concurrency, correction/rebuild, sync replay, a11y/responsive/offline/E2E là bắt buộc. Cargo hiện thiếu nên Rust runtime vẫn là blocker Gate D/E.
