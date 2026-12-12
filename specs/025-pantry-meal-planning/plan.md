# Plan 025 — Kho thực phẩm và Daily Meal Planning

**Version 2.2.0 · UX REVIEW — DEV SERVER · 2026-11-23**

## UX remediation 2.2.0

1. **Shell và Thực đơn ngày:** một tiêu đề trang, thứ tự điều hướng theo công việc, focus trap trên mobile; đưa ngày, tổng quan và các bữa lên trước, gom hành động phụ.
2. **Dữ liệu thực phẩm và Kho:** danh sách trước biểu mẫu, nhãn/đơn vị nhìn thấy được, thuật ngữ đời thường, trạng thái rỗng có hành động nối luồng.
3. **Planner và tổng hợp:** chỉ dùng khẩu phần đã xác minh, cho nhiều thành phần trong preview/confirm, hiển thị shortage có đường khắc phục và bổ sung tổng hợp Tuần/Tháng hữu dụng.
4. **Verification:** test hồi quy React/Rust, lint và E2E a11y/responsive trên dev server. Production/Tauri build chỉ chạy sau khi User duyệt giao diện.

## Gate A → E

- **A — Audit:** đọc General Spec, constitution, journal, Feature 024/025/028/031/032 và ADR; chụp Git status; xác minh authoritative pantry/meal/target writes, document/projection/outbox transaction, sync replay/dedupe, highest migration và legacy mapping. Đây là blocker trước schema/cutover.
- **B — Requirements:** khóa EARS, MVP/Phase 2/3, invariants, acceptance, edge cases và traceability UC-30/31.
- **C — Architecture:** khóa relational schema, fixed-point/rounding, timezone/local-date, IPC/typed errors, idempotency, migration/backfill/cutover/rollback, test matrix và write-set.
- **D — Implementation:** triển khai D0→D8 theo dependency dưới đây.
- **E — Verification:** tests/lint/build, fresh/rerun/upgrade, replay/concurrency, coverage ≥80%, a11y/responsive/offline/E2E. Chỉ dùng output thực tế làm evidence.

## Kiến trúc đích

`React → typed adapter → Tauri IPC → Rust validators/services → SQLite transaction → canonical tables + rebuildable projections + sync outbox`.

Sau compatibility cutover, Rust/SQLite relational là source of truth; JSON document chỉ là legacy compatibility. Canonical records là ConsumptionEvent và PantryMovement; EatenRecord/DailySummary là projection. UI chỉ báo success sau native commit.

Các entity dự kiến (tên khóa tại Gate C): DailyMealPlan, PlannedMeal, PlannedComponent, ConsumptionEvent, EatenComponent, EatenRecord, PantryItem, PantryMovement, MacroTargetRevision, DailySummary, MutationReceipt, SyncOutbox. Bắt buộc FK, unique daily plan, nonnegative stock, stable source identity, payload version và indexes truy vấn local date/history.

Mutation envelope: `operation_id`, `idempotency_key`, `expected_revision`, `payload_version`, `local_date/timezone` khi áp dụng. Typed errors: `validation_error`, `needs_input`, `not_found`, `revision_conflict`, `idempotency_conflict`, `insufficient_stock`, `policy_violation`, `persistence_error`, `sync_conflict`.

IPC dự kiến: get daily workspace/period summary/history/pantry/target; create daily plan; upsert meal; set meal state; record/correct/reverse consumption; adjust stock; update target; preview plan. Tên cuối cùng theo convention hiện hữu sau Gate A.

## Cutover và slices

1. Inventory legacy schema/write paths; thiết kế migration append-only.
2. Backfill idempotent bằng stable source identity; reconcile counts/references/quantities/snapshots.
3. Chạy compatibility reads và projection parity.
4. Chuyển authoritative writes sang một relational transaction; ngừng legacy writes; kiểm tra replay.

| Slice | Nội dung | Phụ thuộc | Evidence thoát |
| --- | --- | --- | --- |
| D0 | Compatibility mapping, persistence foundation | A–C | backfill/cutover tests |
| D1 | Verified food/version/conversion/allergen | D0 | domain/Rust tests |
| D2 | Pantry ledger, stock, idempotency/concurrency | D0,D1 | transaction tests |
| D3 | Macro fixed-point, TargetRevision | D0, F024 | boundary/history tests |
| D4 | Daily plan, multi-day demand, Daily View | D1–D3 | domain/UI tests |
| D5 | Consumption, state, correction/undo | D2,D4 | atomic/replay/UI tests |
| D6 | Migration, projections, outbox/replay | D5 | fresh/rerun/upgrade/sync |
| D7 | DailySummary, Week/Month | D3,D6 | aggregate/backdate tests |
| D8 | a11y, responsive, offline, E2E | D4–D7 | quality evidence |

D1 và D3 có thể song song; D2 song song D3. Food, Pantry, Macro, Meal, Analytics, UI và Persistence agents phải có write-set đường dẫn không giao nhau. Coordinator sở hữu General Spec, constitution, journal, Feature 025 docs, App/index CSS, IPC registries, Tauri/package config. Backup bắt buộc trước refactor file >200 dòng.

## Risk, rollback và DoD

Rủi ro chính: legacy authority không rõ, duplicate retry, pantry race, projection sai sau correction, target/timezone lệch lịch sử, migration mất field, replay nhân đôi, optimistic UI sai. Giảm thiểu bằng Gate A, unique receipt/hash, transaction/revision, event replay/rebuild tests, effective-dated target, mapping reconciliation và commit acknowledgment.

Migration append-only; không sửa 19 Flyway V1. Backfill idempotent và có validation report. Nếu parity fail thì dừng cutover, giữ nguồn; không xóa history hoặc tự downgrade. Sau mỗi gate/slice cập nhật journal với ngày, quyết định, file, lệnh, kết quả, warning, blocker, bước tiếp. Không commit/push/deploy.

Trạng thái: **COMPLETE — LOCAL**. Gate A→E và evidence chi tiết tại `tasks.md`, `gate-e-report.md` và journal mục 71; chưa commit/push/deploy.
