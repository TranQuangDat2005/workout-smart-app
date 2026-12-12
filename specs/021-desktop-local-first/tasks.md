# Tasks 021 — D1 desktop local-first

- [x] T021-01 Gate A audit/conflict matrix.
- [x] T021-02 ADR 0001–0004.
- [x] T021-03 Gate B canonical V2 specs/constitution/AGENTS/lifecycle.
- [x] T021-04 Gate C D1 schema, IPC, errors, threat model và test matrix.
- [x] T021-05 Tauri/Cargo scaffold và valid configuration.
- [x] T021-06 SQLite migration/repository/validation/Rust tests.
- [x] T021-07 Typed bridge và TS validation/tests.
- [x] T021-08 Onboarding, local Home, Settings và React tests.
- [x] T021-09 Jest/lint/TypeScript/Vite build.
- [x] T021-10 Rust fmt/test/clippy/Tauri build.
- [x] T021-11 Acceptance evidence và nhật ký.
- [x] T021-12 Native persistence migration registry, profile calorie parity và Rust retry/rollback evidence.

Task chỉ được check khi command/evidence tương ứng đã chạy. Thiếu Rust toolchain giữ T021-10 và D1 ở trạng thái chưa hoàn tất.

## Evidence T021-12 — 2026-11-21

- `cargo fmt --all -- --check` → PASS.
- `cargo test --all-targets` → PASS, 10 tests (migration fresh/rerun/retry/legacy upgrade, serde calorie fields, save/get/history, validation và transaction rollback).
- `cargo clippy --all-targets -- -D warnings` → PASS.
- Dùng Rust toolchain project-local theo `bootstrap-tauri-local.ps1`; không sửa `001_profile.sql`, frontend/package files hoặc `nhatky.md`.
