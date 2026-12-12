# WorkoutSmartApp V2 — Feature lifecycle

**Date:** 2026-11-21

| Feature V1 | V2 status | Replacement/action |
| --- | --- | --- |
| 001 profile-history | Superseded | UC-25 profile local + UC-28 history |
| 002 nutrition-tracking | Adapt | UC-30; port deterministic formulas |
| 003 social-community | Retired | Không có replacement |
| 005 stats-reports | Adapt | UC-32 local statistics |
| 006 admin-management | Retired | Local settings/library dùng UC mới, không admin |
| 007 core-auth | Retired | UC-25 onboarding không account |
| 008 workout-plan | Adapt | UC-26/27 |
| 009 workout-tracking | Adapt | UC-28; SQLite primary |
| 010 uiux-polish | Adapt | Áp dụng theo từng desktop slice |
| 011 custom-exercise | Adapt | UC-29 |
| 012 exercise-library-filters | Adapt | UC-29 |
| 013 manual-workout-builder | Adapt | UC-26/27 |
| 014 advanced-sets | Adapt | UC-28 |
| 015 time-based-exercises | Adapt | UC-28 |
| 016 workout-execution-mode | Adapt | UC-28 |
| 017 workout-music | Deferred | Không thuộc D1–D8 baseline |
| 020 intelligent-pt-nutrition | Superseded contracts | UC-31/33; local ownership/credential store |
| 021 desktop-local-first | Active | D1 implementation baseline |
| 033 zed-style-llm | Active | UC-36 provider registry và right chat panel |
| 034 ai-conversation-threads | Active | UC-37 local threads và bounded multi-turn context |
| 035 commercial-distribution | Active | UC-38 commercial release package và integrity evidence |
| 036 premium-desktop-ui | Active | UC-39 accessible desktop shell, navigation và visual system |
| 037 zed-provider-parity | Active | UC-40 provider sections, compatible API popover và configuration sub-page |

Retired/superseded specs được giữ nguyên làm lịch sử. Mã UC-01..24 không tái sử dụng.

Ngày 2026-12-12, mã nguồn frontend V1 đã được gỡ khỏi worktree vì không còn được import từ entrypoint V2: `web/src/pages`, `web/src/services`, `web/src/context` và các component V1 (`AppShell`, `AuthLayout`, `Button`, `ExerciseBrowser`, `Icon`, `Spinner`, `TextField`) cùng 12 file test của chúng. `components/Modal.tsx` vẫn được V2 dùng nên giữ lại. Spec V1 ở trên vẫn mô tả các file đó; xem lại trong lịch sử Git.

Cùng ngày, các bản triển khai web-first đã được thay thế cũng được gỡ vì không còn module nào import: `features/nutrition/NutritionWorkspace.tsx`, `features/nutrition/FoodSettings.tsx`, `features/pantry/PantryWorkspace.tsx`, `features/assistant/AssistantWorkspace.tsx`, `desktop/pantryStore.ts`, `domain/pantry.ts`, `domain/sync.ts` cùng năm file test của chúng. Dinh dưỡng và kho thực phẩm nay do `features/nutrition025/*` và Feature 025 cung cấp, trợ lý do `features/assistant/AssistantPanel.tsx`, đồng bộ do Rust trong `web/src-tauri/src/sync`. `domain/statistics.ts` được giữ lại vì là bản triển khai duy nhất của FR-027-001 đến 015, dù hiện chưa có giao diện nào dùng.
