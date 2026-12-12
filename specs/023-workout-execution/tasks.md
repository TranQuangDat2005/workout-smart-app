# Tasks 023

- [x] Spec/plan.
- [x] Session domain + idempotency/volume tests.
- [x] Persistence + reload.
- [x] Execution UI + rest timer + RPE.
- [x] History summary.
- [x] Jest/lint/build/runtime evidence.
- [x] Actual reps/duration + RIR/pain validation.
- [x] Correction UI giữ identity/completedAt và reload persistence.
- [x] Detailed history + double-submit regression tests.
- [x] Execution order, skip và focus mode persistence.
- [x] Audited same-measure exercise substitution giữ immutable start snapshot.
- [x] Domain/UI/projection regression và coverage cho phần mở rộng.
- [x] Advanced per-set target, set type và V1 snapshot preservation.

## Evidence D3 mở rộng — 2026-11-21

- Targeted Jest workout domain/store/UI: 3 suites, 13 tests PASS.
- Coverage `workout.ts` + `workoutStore.ts`: 93,75% lines, 87,93% statements, 94,44% functions.
- Full Jest sau regression rollover: 31 suites, 118 tests PASS.
- `npm.cmd run lint`, `npm.cmd run build`, `git diff --check` PASS.
- `cargo tauri build` PASS; NSIS bundle được tạo lại.
