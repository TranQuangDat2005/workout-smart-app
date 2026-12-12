# Tasks 025 — Implementation backlog

**Version 2.2.0 · UX REVIEW — DEV SERVER · 2026-11-23**

Status: `PLANNED` cho discovery đã định danh; `PENDING` chưa có evidence; `PASS` chỉ khi có output; `BLOCKED` có blocker cụ thể; `FAIL` verification không đạt.

| ID | Gate/Slice | Task | Evidence | Status |
| --- | --- | --- | --- | --- |
| T025-A01 | A | Đọc specs/constitution/journal/ADR liên quan và Git status | `gate-a-audit.md` | PASS |
| T025-A02 | A | Audit authoritative writes và document/projection/outbox transaction | `gate-a-audit.md` | PASS |
| T025-A03 | A | Audit replay/dedupe/conflict, highest migration và legacy mapping | `gate-a-audit.md` | PASS |
| T025-A04 | A | Ghi blocker disposition và Gate A evidence | `gate-a-audit.md`, journal mục 65 | PASS |
| T025-B01 | B | Review/khóa EARS, phases, acceptance và edge cases | `gate-b-review.md` | PASS |
| T025-B02 | B | Trace Feature 024, General Spec, UC-30/31 | `gate-b-review.md` | PASS |
| T025-C01 | C | Khóa invariants, state, schema/constraints/indexes | `gate-c-design.md` | PASS |
| T025-C02 | C | Khóa IPC/errors/revision/idempotency/fixed-point | `gate-c-design.md` | PASS |
| T025-C03 | C | Khóa migration/backfill/cutover/rollback và write-set | `gate-c-design.md` | PASS |
| T025-D00 | D0 | Backup file >200 dòng; implement compatibility/persistence foundation | migration 015 + compatibility; Rust 103 PASS; coverage 90,26% | PASS |
| T025-D01 | D1 | Implement food version/provenance, nutrition conversion, allergen/composite guards | Rust 16 + React/domain 7 PASS | PASS |
| T025-D02 | D2 | Append-only pantry migration, ledger/projection, validation/concurrency/idempotency | migration + pantry Rust 4 PASS | PASS |
| T025-D03 | D2 | Pantry IPC, adapter và inventory UI | React 2 PASS; E2E persistence | PASS |
| T025-D04 | D3 | Macro fixed-point, TargetRevision, Remaining/Over/Forecast | Rust boundary/history 3 PASS | PASS |
| T025-D05 | D4 | Daily plan schema/domain, multi-day demand/shortage | meal/planner Rust 8 PASS | PASS |
| T025-D06 | D4 | Daily View, portion editing và date navigation | Daily React 3 PASS | PASS |
| T025-D07 | D5 | Consumption/Event/Eaten schema và atomic pantry deduction/projection | atomic transaction regressions PASS | PASS |
| T025-D08 | D5 | Actual classifications, multiple events, explicit Completed/Skipped | state/aggregate regressions PASS | PASS |
| T025-D09 | D5 | Correction/undo + compensating movement; ba luồng ghi ăn | React + Chromium correction/reload PASS | PASS |
| T025-D10 | D6 | Remaining migrations, atomic outbox, replay/dedup và projection rebuild | relational replay/dedupe/checkpoint 3 PASS | PASS |
| T025-D11 | D6 | Fresh DB, rerun, legacy upgrade và reconciliation | migration/reconcile + V1 SHA report PASS | PASS |
| T025-D12 | D7 | DailySummary + Week/Month, separate Remaining/Over, missing-day UI | aggregate + day/week/month tests PASS | PASS |
| T025-D13 | D8 | A11y/keyboard/focus/error, responsive 360×560, offline/restart | Playwright/axe 7/7 PASS | PASS |
| T025-D14 | D8 | E2E Daily → eaten → correction → analytics | Chromium journey PASS | PASS |
| T025-E01 | E | Jest/coverage ≥80%, lint, TypeScript/Vite build | 175 PASS; coverage 91.25% lines; lint/build PASS | PASS |
| T025-E02 | E | Cargo tests, Tauri build, migration/replay/concurrency regressions | 139 PASS/2 ignored; clippy/Tauri PASS | PASS |
| T025-E03 | E | Final a11y/responsive/offline review, traceability và journal | `gate-e-report.md`, journal mục 71 | PASS |
| T025-U01 | UX | Audit theo vai User và UI/UX; khóa EARS remediation | phản biện hai agent, `spec.md` 2.2.0 | PASS |
| T025-U02 | UX | Sửa shell, thứ tự điều hướng, một H1 và focus mobile | 11 React PASS; Chromium a11y/responsive PASS | PASS |
| T025-U03 | UX | Sắp lại Daily View, nhãn/đơn vị, hành động bữa ăn và feedback | React + Chromium journey PASS | PASS |
| T025-U04 | UX | Nối luồng Dữ liệu thực phẩm → Kho → Thực đơn | React + Chromium persistence PASS | PASS |
| T025-U05 | UX | Planner dùng verified serving, multi-component và shortage recovery | implementation + browser regression PASS; Rust test chờ toolchain | PENDING |
| T025-U06 | UX | Import FoodReference từ CSV/TSV/XLSX qua preview/confirm | parser, UI, regression và browser evidence | IN PROGRESS |
| T025-U06 | UX | Tổng hợp Tuần/Tháng, responsive/a11y/lint; chạy dev để User duyệt | tsc/lint PASS; Chromium 7/7 PASS; dev `:5173` | PASS (DEV) |

Thứ tự: `A → B → C → D0 → {D1,D3} → D2 → D4 → D5 → D6 → D7 → D8 → E`.

Mỗi task chỉ PASS khi requirement được trace, implementation/schema đúng architecture, frontend và Rust validation phù hợp, tests thực chạy, atomicity/revision/idempotency và legacy preservation được chứng minh, journal được cập nhật. Feature hoàn tất local; không commit/push/deploy.
