# Plan 034 — Gate A → E

## Gate A/B

- Audit Feature 033 và tài liệu Zed chính thức: gap chính là thread/history/context nhiều lượt.
- Bổ sung UC-37 và FR-V2-027..031 vào General Spec 2.3.0.

## Gate C

- Migration 014: `assistant_threads`, `assistant_messages`.
- Typed IPC: list/create/load/rename/archive/delete/record exchange; request v2 dùng stable thread ID.
- Context chỉ gồm role + normalized content; giới hạn 20 message/32 KiB.
- Threat mapping: prompt injection, oversized context, raw response persistence, delete khi request đang chạy.

## Gate D

1. D1 migration + repository + tests.
2. D2 provider adapters nhận multi-turn messages và atomic persistence.
3. D3 desktop adapter + panel thread management.
4. D4 regression proposal/confirm, cancellation và accessibility.

## Gate E

- Rust fmt/test/clippy + coverage module mới ≥80%.
- Jest/lint/build + Chromium journey.
- Chỉ package 2.3.0 sau khi toàn bộ evidence phù hợp PASS.
