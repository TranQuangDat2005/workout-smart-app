# NHẬT KÝ DỰ ÁN — WORKOUTSMARTAPP V2

**Cập nhật:** 2026-11-22 
**Trạng thái hiện tại:** Feature 035 đã hoàn tất toàn bộ task local và tạo commercial customer bundle Windows x64 2.4.0 theo evidence mục 50–52. Installer còn `NotSigned`; Authenticode, clean Windows install/uninstall và legal/support identity review là task external trước khi bán rộng rãi. Import V1 đã retired theo Feature 032. 
**Prompt bàn giao:** \`docs/orchestration/master-prompt-workoutsmart-v2.md\`

## 1. Mục tiêu

Chuyển WorkoutSmartApp thành ứng dụng desktop cá nhân, local-first, sử dụng Tauri + React + TypeScript + SQLite. Mọi chức năng tập luyện, dinh dưỡng và thống kê hoạt động offline. OneDrive dùng để đồng bộ tùy chọn giữa các máy theo bản ghi thay đổi. Trợ lý AI dùng LLM Provider do người dùng cấu hình, hỗ trợ thao tác sau khi người dùng xem trước và xác nhận.

Người dùng đã đồng ý định hướng kế hoạch V2 ngày 2026-11-21 và yêu cầu một prompt cùng nhật ký để phiên AI khác có thể tiếp quản. Những chi tiết kỹ thuật còn mở cần được giải quyết trong spec/ADR trước khi triển khai.

## 2. Đã làm

- [x] Đọc specs/General Spec.md v0.5 và nhận diện stack Web/API/PostgreSQL, JWT, xã hội, admin vẫn còn trong đặc tả.
- [x] Đọc AGENTS.md v1.8.0 và ghi nhận các hướng dẫn đã lỗi thời về stack, AI và tình trạng dự án chưa có code.
- [x] Đọc .specify/memory/constitution.md v3.0.0. Constitution hiện cho phép Intelligent PT tùy chọn nhưng vẫn khóa stack Spring Boot/PostgreSQL.
- [x] Đọc docs/orchestration/scope-decision-personal-app.md. Tài liệu đã chốt single-user nhưng chưa chuyển sang desktop Tauri/SQLite.
- [x] Đọc docs/orchestration/master-prompt-intelligent-pt.md và intelligent-pt-progress.md. Đây là checkpoint luồng feature 020 cũ; không đại diện cho việc triển khai V2.
- [x] Kiểm tra trạng thái Git và danh sách feature specs.
- [x] Soạn prompt tiếp quản ở docs/orchestration/master-prompt-workoutsmart-v2.md gồm kiến trúc, nghiệp vụ, kế hoạch tám giai đoạn, quy trình kiểm tra và bảo toàn dữ liệu.
- [x] Tạo nhật ký nhatky.md để ghi quyết định, tiến độ, trạng thái kiểm chứng, việc chưa làm và cách tiếp tục.
- [x] Gate A: kiểm kê trạng thái thật của Git, code V1, scaffold Tauri, specs và 19 Flyway migrations.
- [x] Gate A: lập conflict matrix tại docs/orchestration/v2-gate-a-audit.md.
- [x] Gate A: chốt ADR 0001 desktop local-first, ADR 0002 Campaign, ADR 0003 OneDrive record sync và ADR 0004 import V1.

## 3. Đang làm

- Không còn implementation/package task local đang mở sau Feature 035.
- Chờ owner cung cấp certificate + clean VM và duyệt legal/support identity để đóng T035-09 trước khi bán rộng rãi.
- Chờ User cung cấp môi trường/credential nếu muốn chạy live-provider smoke, two-device OneDrive, ký code hoặc fresh-machine install/uninstall.
- Không tự đọc secret, deploy, ký giả hoặc dùng dữ liệu khách hàng để né blocker external.

Các checkpoint Gate A/B ở phần đầu là lịch sử. Trạng thái mới nhất luôn lấy theo mục có số lớn nhất ở cuối nhật ký.

## 4. Quyết định sản phẩm V2

| Chủ đề | Định hướng đã đồng ý |
| --- | --- |
| Sản phẩm | Ứng dụng desktop cho một người dùng cá nhân |
| Nền tảng | Tauri + React + TypeScript |
| Dữ liệu | SQLite cục bộ, local-first và offline |
| Đồng bộ | OneDrive tùy chọn, bản ghi có ID/version, Last-Write-Wins |
| AI | LLM Provider BYOK, chat và tool calling có xác nhận |
| Lịch tập | Lịch tuần mặc định lặp vô hạn và Campaign Queue có thời hạn |
| Tập luyện | Màn hình riêng, session snapshot, sets/reps/weight/rest |
| Dinh dưỡng | TDEE Mifflin-St Jeor, macro, thực đơn và pantry |
| RAG | SQLite FTS5, tính nutrition bằng logic cục bộ |
| Thống kê | Tiến bộ cá nhân, volume, PR, calo/macro và streak |
| UX | Bắt đầu buổi tập hôm nay trong tối đa hai lượt nhấn |

Không đưa đăng ký/đăng nhập WorkoutSmartApp, JWT/OTP, mạng xã hội, leaderboard nhiều người, admin nhiều tài khoản hoặc thanh toán vào V2. Giữ thống kê streak cá nhân nếu phù hợp.

## 5. Trạng thái Git đã quan sát

Nhánh được kiểm tra là feature/intelligent-pt-nutrition. Trước khi tạo hai file bàn giao, Git báo các thay đổi sau:

text
## feature/intelligent-pt-nutrition
 M .specify/memory/constitution.md
 M specs/002-nutrition-tracking/data-model.md
 M specs/002-nutrition-tracking/plan.md
 M specs/002-nutrition-tracking/spec.md
 M \"specs/General Spec.md\"
?? .dotnet-local/
?? .env.docker
?? .nuget-local/
?? backend/WorkoutSmart.Api.Tests/
?? backend/WorkoutSmart.Api/
?? docs/orchestration/
?? specs/020-intelligent-pt-nutrition/


Snapshot được kiểm tra lại ngày 2026-11-21 và vẫn ở nhánh `feature/intelligent-pt-nutrition`; hiện có thêm `docs/ADR/`, `specs/021-desktop-local-first/` và `web/src-tauri/` chưa theo dõi. Không coi các tệp chưa theo dõi là tệp rác. Hai thư mục ASP.NET chỉ chứa `bin/obj`, không có source/project file; vẫn không xóa. Không đọc .env, .env.docker, *.secret hoặc credentials/*. Không reset/clean, xóa migration, tự commit, merge, rebase hoặc finish branch.

## 6. Xung đột và trạng thái xử lý

1. General Spec v0.5, constitution v3.0.0 và AGENTS.md vẫn mô tả V1. Conflict đã audit; nội dung canonical sẽ được sửa ở Gate B.
2. Tài liệu single-user cũ dùng Spring/PostgreSQL được giữ làm lịch sử và bị ADR 0001 supersede cho runtime V2.
3. Feature 003/006/007 sẽ được retire/supersede ở Gate B; không xóa lịch sử và không tái sử dụng UC ID.
4. Feature 020 cần chuyển ownership sang local profile, secret sang OS credential store và thao tác ghi sang typed local tools ở Gate B/C.
5. ASP.NET chưa theo dõi chỉ là build artifacts `bin/obj`; không phải code V2, không xóa khi chưa có yêu cầu cleanup riêng.
6. Import V1 đã chốt nguyên tắc tại ADR 0004: explicit bundle, read-only export, chọn một profile, idempotent, giữ 19 Flyway migration bất biến.
7. Tauri scaffold hiện malformed/incomplete; chỉ sửa sau khi Gate B/C đạt.

## 7. Quyết định nghiệp vụ/kiến trúc đã chốt ở Gate A

- Lịch hiệu lực: ngoại lệ ngày cụ thể > Campaign active > lịch tuần mặc định; workout session luôn lưu snapshot.
- Campaign có state machine draft/queued/active/paused/completed/cancelled, hỗ trợ bắt đầu giữa tuần, pause kéo dài thời hạn và rollover idempotent theo local date/IANA timezone.
- Rust core sở hữu SQLite/transaction; React chỉ gọi typed IPC. V1 Spring/PostgreSQL là legacy source, không là runtime V2.
- OneDrive không copy database; đồng bộ immutable encrypted change envelopes, outbox cùng transaction, HLC LWW, tombstone và checkpoint idempotent.
- Adapter đầu tiên dùng thư mục OneDrive do User chọn; Microsoft Graph deferred tới ADR riêng.
- Import V1 không tự động và không gộp multi-user; dùng bundle versioned, stable UUID mapping, backup/dry-run/report.
- TDEE/Rule Engine có thể port từ V1 chỉ sau parity tests; AI/meal/pantry chi tiết tiếp tục được đặc tả ở Gate B/C.

## 8. Việc sẽ làm theo thứ tự

- [x] Gate A — Audit mã nguồn/spec, lập conflict matrix, quyết định ADR và xác định migration strategy.
- [ ] Gate B — Cập nhật General Spec V2, constitution, AGENTS.md, feature specs và acceptance criteria EARS.
- [ ] Gate C — Thiết kế SQLite schema/state machines, migrations, tool contracts, sync protocol, UX và speckit tasks.
- [ ] Gate D1 — Tauri desktop, SQLite, hồ sơ cá nhân.
- [ ] Gate D2 — Kho bài tập, lịch tuần, Campaign Queue.
- [ ] Gate D3 — Tập luyện, rest timer, RPE, session snapshot và lịch sử.
- [ ] Gate D4 — Body metrics, TDEE, macro, food database và nutrition log.
- [ ] Gate D5 — Pantry, meal planning, FTS5/RAG.
- [ ] Gate D6 — LLM Provider, chat, tool calling, preview/confirm và policy validation.
- [ ] Gate D7 — OneDrive sync theo bản ghi có mã hóa, idempotency và LWW.
- [ ] Gate D8 — Thống kê, tối ưu UI/UX, đóng gói desktop.
- [ ] Gate E — Lint, typecheck, unit/integration/e2e, desktop build, migration/offline/sync/security tests và review độc lập.

## 9. Trạng thái kiểm chứng

| Hạng mục | Trạng thái |
| --- | --- |
| Git branch/status | Đã kiểm tra ngày 2026-11-21 |
| General Spec v0.5 | Đã đọc |
| Constitution v3.0.0 | Đã đọc |
| AGENTS.md | Đã đọc |
| Quyết định single-user cũ | Đã đọc |
| Prompt bàn giao V2 | Đã tạo |
| Nhật ký V2 | Đã tạo |
| Conflict matrix và ADR V2 | Đã hoàn tất Gate A; xem audit + ADR 0001–0004 |
| General Spec/feature specs V2 | Chưa cập nhật |
| Code desktop V2 | Chưa triển khai |
| Build/test V2 | Chưa chạy |
| Migration dữ liệu thực | Chưa thực hiện |
| Flyway V1 | 19 file, không có worktree change |
| Tauri scaffold | Chưa build được; config JSON hiện invalid, thiếu Cargo/lib/migration |

## 10. Cách tiếp tục khi phiên hiện tại kết thúc

1. Đọc toàn bộ nhatky.md, sau đó docs/orchestration/master-prompt-workoutsmart-v2.md.
2. Kiểm tra git status --short --branch, file mới và thay đổi của các phiên khác.
3. Đọc lại tài liệu canonical, code và migrations; đánh dấu mọi phát hiện khác với checkpoint.
4. Bắt đầu từ Gate B; không lặp lại Gate A đã có audit và ADR evidence.
5. Sau mỗi gate, cập nhật nhật ký với thời gian, file sửa, quyết định, lệnh test, kết quả, lỗi và việc tiếp theo.
6. Đánh dấu hoàn thành chỉ khi có bằng chứng thực tế. Không tuyên bố đã triển khai hoặc đã test dựa trên prompt.

**Điểm dừng hiện tại:** Gate A đã đạt. Bước tiếp theo là Gate B — cập nhật General Spec, constitution, AGENTS.md và feature lifecycle; chưa sửa code Tauri trước khi Gate C có plan/tasks được duyệt.

## 11. Bản ghi Gate A — 2026-11-21

**Quyết định:** Chấp nhận ADR 0001–0004 và conflict matrix. Gate A đạt ở mức tài liệu/kiến trúc; không tuyên bố sản phẩm hoặc D1 hoàn tất.

**File sửa/tạo:**

- `docs/orchestration/v2-gate-a-audit.md`
- `docs/ADR/0001-desktop-local-first.md`
- `docs/ADR/0002-schedule-campaign-resolution.md`
- `docs/ADR/0003-onedrive-record-sync.md`
- `docs/ADR/0004-v1-data-import.md`
- `nhatky.md`

**Lệnh kiểm tra và kết quả:**

- `git status --short --branch` → nhánh `feature/intelligent-pt-nutrition`; worktree dirty được bảo toàn.
- `git diff --check` → pass, không có lỗi whitespace trong tracked diff.
- Kiểm tra ADR bằng PowerShell/`rg` → 4 ADR đều có trạng thái Accepted; không còn chuỗi `\\n` literal.
- Đếm migration + `git status --short -- backend/src/main/resources/db/migration` → 19 file; không có thay đổi migration.
- Parse `web/src-tauri/tauri.conf.json` → fail như audit dự kiến; đây là evidence scaffold chưa đạt Gate D, không phải lỗi Gate A.
- Kiểm kê code → 182 Java production files, 32 Java test files; ASP.NET untracked không có source ngoài `bin/obj`.

**Build/test:** Không chạy build ứng dụng vì Gate A chỉ thay đổi tài liệu và implementation Tauri chưa đủ manifest để build. Không dùng việc này làm bằng chứng hoàn tất sản phẩm.

**Blocker:** Không có blocker cho Gate B. Gate D bị chặn bởi Gate B/C và scaffold Tauri malformed/incomplete.

**Bước tiếp theo:** Thực hiện Gate B theo thứ tự General Spec V2 → constitution → AGENTS.md → lifecycle feature/UC → refine feature 020/021, rồi ghi bản kiểm chứng mới vào nhật ký.

## 12. Gate B/C và D1 implementation — 2026-11-21

**Quyết định:** Gate B và Gate C cho D1 đã được cụ thể hóa. Runtime canonical chuyển sang Tauri/React/Rust/SQLite; UC-01..24 không tái sử dụng. D1 dùng typed IPC và SQLite transaction cho profile/history.

**File chính:** `specs/General Spec.md`, `.specify/memory/constitution.md`, `AGENTS.md`, `specs/V2-feature-lifecycle.md`, `specs/021-desktop-local-first/*`, `web/src-tauri/*`, `web/src/desktop/profile.ts`, `web/src/App.tsx`, `web/src/main.tsx`, `web/src/index.css`.

**Backup:** `docs/backups/gate-b-2026-11-21/` chứa General Spec v0.5 và constitution v3.0.0 trước refactor.

**Lệnh và kết quả:**

- `npm.cmd test -- --runInBand` → PASS, 14 suites/54 tests.
- `npm.cmd run lint` → PASS.
- `npm.cmd run build` → PASS, TypeScript + Vite production build.
- Parse `tauri.conf.json` → PASS.
- `rustc --version` / `cargo --version` → BLOCKED, Rust toolchain chưa cài.

**Acceptance hiện có:** TS profile normalization/boundary tests pass; browser build không còn phụ thuộc AuthProvider/JWT route; Tauri config parse được; SQLite migration/repository/Rust tests đã viết nhưng chưa chạy.

**Blocker:** Chưa thể chạy `cargo fmt/test/clippy` hoặc Tauri desktop build. Vì vậy T021-06, T021-08, T021-10, T021-11 và D1 vẫn chưa hoàn tất.

**Bước tiếp theo:** Cài Rust stable + Windows Tauri prerequisites, chạy/fix native checks; bổ sung React onboarding/retry tests và acceptance mở lại profile trước khi chuyển D2.

## 13. Chuyển ưu tiên web-first — 2026-11-21

**Quyết định:** Theo yêu cầu owner, tạm hoãn kiểm chứng desktop native. Web preview được phép lưu profile/history không nhạy cảm trong browser localStorage; Tauri IPC/SQLite vẫn là persistence canonical khi đóng gói desktop.

**Giới hạn:** Không lưu provider key, sync key hoặc secret trong browser storage. Web fallback không thay thế Rust migration/desktop acceptance evidence.

**File sửa:** `web/src/desktop/profile.ts`, test tương ứng và spec/plan 021.

**Lệnh và kết quả:** `npm.cmd test -- --runInBand` PASS 14 suites/56 tests; `npm.cmd run lint` PASS; `npm.cmd run build` PASS; `git diff --check` PASS.

**Runtime evidence:** Vite chạy tại `http://127.0.0.1:5173/`; HTTP probe trả 200.

**Bước tiếp theo:** Khởi động Vite local và tiếp tục D2 theo web-first với persistence adapter tách biệt.

## 14. Việt hóa và mục tiêu calo linh hoạt — 2026-11-21

**Quyết định owner:** Frontend ưu tiên tiếng Việt; không hard-code mức giảm calo. User có thể nhận gợi ý cá nhân hóa/AI khi hỏi hoặc tự nhập mức điều chỉnh so với TDEE. AI không tự lưu; mọi giá trị phải qua safety policy và xác nhận.

**File sửa:** `web/src/App.tsx`, `web/src/index.css`, `web/src/desktop/profile.ts`, tests, General Spec và constitution.

**Bước tiếp theo:** Chạy test/lint/build và kiểm tra hot reload trên web đang chạy.

**Kết quả:** Jest PASS 14 suites/58 tests; ESLint PASS; TypeScript + Vite build PASS; `git diff --check` PASS; web runtime trả HTTP 200 tại `http://127.0.0.1:5173/`.

## 15. D2 web-first — Lịch tập và Campaign — 2026-11-21

**Quyết định:** Triển khai UC-26/27/29 bằng domain TypeScript thuần và browser persistence adapter. Thứ tự resolve giữ đúng ADR 0002: ngoại lệ ngày > Campaign active > lịch mặc định. Campaign snapshot không đổi khi sửa lịch mặc định.

**File chính:** `specs/022-workout-scheduling/*`, `web/src/domain/schedule.ts`, `web/src/desktop/scheduleStore.ts`, `web/src/features/workspace/WorkoutWorkspace.tsx`, CSS và tests.

**Tính năng:** Kho bài tập tiếng Việt có tìm kiếm; lịch đủ bảy ngày; thêm bài với target mặc định; Home resolve buổi hôm nay; ngoại lệ nghỉ; tạo Campaign theo tuần, queue, auto activate và rollover.

**Kiểm chứng ban đầu:** Jest 15 suites/62 tests PASS; ESLint PASS; TypeScript + Vite build PASS. Bổ sung UI tests trước lượt kiểm chứng cuối D2.

**Bước tiếp theo:** Chạy lại suite với UI tests, HTTP probe và `git diff --check`; nếu pass thì bắt đầu D3 workout execution.

**D2 kết quả cuối:** Jest 16 suites/64 tests PASS; ESLint PASS; build PASS; HTTP 200; `git diff --check` PASS. D2 web-first đạt acceptance đã nêu.

## 16. D3 web-first — Workout execution — 2026-11-21

**Quyết định:** Session lấy snapshot từ lịch đã resolve. Set được UPSERT theo `(exerciseId,setNumber)` để chống double action. Kết quả set persist trước khi rest timer chạy.

**File chính:** `specs/023-workout-execution/*`, `web/src/domain/workout.ts`, `web/src/desktop/workoutStore.ts`, `web/src/features/workout/WorkoutSessionView.tsx`, workspace/CSS và tests.

**Tính năng:** Bắt đầu/tiếp tục active session, nhập weight/RPE, hoàn thành hiệp, countdown nghỉ/bỏ qua, volume, kết thúc buổi và lịch sử local.

**Kiểm chứng ban đầu:** Jest 17 suites/67 tests PASS; ESLint PASS; TypeScript + Vite build PASS. Bổ sung execution UI test trước evidence cuối.

**Bước tiếp theo:** Chạy suite cuối D3; sau đó D4 body metrics/TDEE/macro/food log theo calorie adjustment linh hoạt.

**D3 kết quả cuối:** Jest 18 suites/68 tests PASS; ESLint PASS; TypeScript + Vite build PASS; `git diff --check` PASS; runtime web trả HTTP 200. D3 web-first đạt acceptance trong spec 023.

## 17. D4 web-first — Body metrics và dinh dưỡng — 2026-11-21

**Quyết định:** TDEE dùng Mifflin-St Jeor deterministic. Strategy suggested chỉ hiển thị range theo hồ sơ, không tự tạo target. Custom adjustment chỉ áp sau khi User lưu trong hồ sơ. Meal nutrition tính từ dữ liệu per-100g local.

**File chính:** `specs/024-nutrition-web-first/*`, `web/src/domain/nutrition.ts`, `web/src/desktop/nutritionStore.ts`, `web/src/features/nutrition/NutritionWorkspace.tsx`, workspace/CSS và tests.

**Tính năng:** Lịch sử cân nặng, TDEE/missing-input, suggestion range, target/macro custom, kho thực phẩm local, bữa nhiều món và tổng macro ngày.

**Kiểm chứng trung gian:** ESLint/build PASS. Test đầu phát hiện expected thủ công sai (BMR đúng là 1617,5; target đúng là 2232), đã sửa test oracle và thêm UI test.

**Bước tiếp theo:** Chạy acceptance cuối D4; nếu pass chuyển D5 pantry/meal planning.

**D4 kết quả cuối:** Jest 20 suites/74 tests PASS; ESLint PASS; build PASS; diff check PASS; HTTP 200. D4 web-first đạt acceptance spec 024.

## 18. D5 web-first — Pantry và meal planning — 2026-11-21

**Quyết định:** D5 chỉ hỗ trợ gram khi chưa có bảng conversion canonical. Proposal ưu tiên expiration sớm, không mutate pantry trước xác nhận và consume idempotent theo key.

**File chính:** `specs/025-pantry-meal-planning/*`, `web/src/domain/pantry.ts`, `web/src/desktop/pantryStore.ts`, `web/src/features/pantry/PantryWorkspace.tsx`, workspace/CSS và tests.

**Tính năng:** Thêm/xem pantry, hạn dùng, gợi ý bữa deterministic, nutrition verified, grocery notice, preview/confirm và trừ tồn đúng một lần.

**Bước tiếp theo:** Chạy Jest/lint/build D5; sau đó D6 AI chat/tool preview-confirm.

**D5 kết quả cuối:** Sau khi sửa selector UI test, Jest 22 suites/78 tests PASS; ESLint/build PASS. D5 web-first đạt acceptance spec 025.

## 19. D6 web-first — Assistant preview/confirm shell — 2026-11-21

**Quyết định:** Browser không nhận/lưu provider key. D6 web-first cung cấp offline fallback và contract controlled tool. Calorie proposal chỉ lưu sau explicit confirmation; provider adapter remote deferred tới secure runtime.

**File chính:** `specs/026-assistant-preview-confirm/*`, `web/src/domain/assistant.ts`, `web/src/features/assistant/AssistantWorkspace.tsx`, workspace/CSS và tests.

**Bước tiếp theo:** Chạy acceptance D6. Sau đó D7 sync protocol implementation hoặc D8 statistics tùy blocker secure runtime.

**D6 kết quả:** Jest 24 suites/81 tests PASS; ESLint/build PASS. Remote provider/BYOK chưa hoàn tất và không được giả lập bằng secret browser.

## 20. D8 web-first — Statistics — 2026-11-21

**Quyết định:** Ưu tiên D8 trước D7 vì statistics hoàn toàn local; D7 cần secure key lifecycle không có trong browser. Stats chỉ dùng completed/eaten records.

**File chính:** `specs/027-personal-statistics/spec.md`, `web/src/domain/statistics.ts`, `web/src/features/statistics/StatisticsWorkspace.tsx`, integration navigation/CSS và tests.

**Bước tiếp theo:** Chạy acceptance D8; ghi blocker D7 và rà soát tổng thể web-first.

**Kiểm chứng trung gian:** Jest 25 suites/83 tests PASS; ESLint PASS. Build phát hiện `Array.at` không thuộc ES2020, đã thay bằng index tương thích; cần chạy lại build cuối.

**D8 kết quả cuối:** Jest 25 suites/83 tests PASS; ESLint/build/diff check PASS; HTTP 200.

## 21. D7 protocol core — 2026-11-21

**Quyết định:** Implement phần conflict/idempotency/tombstone thuần có thể kiểm thử trên web. Không implement transport OneDrive hoặc lưu encryption key trong browser.

**File:** `specs/028-sync-protocol-core/spec.md`, `web/src/domain/sync.ts` và tests.

**Blocker còn lại:** D7 hoàn chỉnh cần OS credential store, authenticated encryption, filesystem/Graph transport và crash tests trong secure desktop runtime.

**Tổng kiểm chứng web-first sau D7 core:** Jest 26 suites/86 tests PASS; ESLint PASS; TypeScript + Vite build PASS; `git diff --check` PASS; runtime `http://127.0.0.1:5173/` trả HTTP 200.

**Bước tiếp theo tự động:** Rà soát UX/e2e và data migration của các adapter web; phần provider remote, OneDrive transport và desktop acceptance giữ blocked cho đến khi owner cho phép quay lại secure desktop runtime/toolchain.

## 22. Checkpoint tổng hợp và phần còn lại — 2026-11-21

**Trạng thái xác minh:** Web dev runtime hoạt động tại `http://127.0.0.1:5173/`. Lần kiểm chứng gần nhất: Jest 26 suites/86 tests PASS; ESLint PASS; TypeScript + Vite build PASS; `git diff --check` PASS; HTTP 200. Worktree vẫn dirty trên `feature/intelligent-pt-nutrition`; không commit/merge/push/deploy.

### Đã đạt ở phạm vi web-first hiện tại

- Hồ sơ local, giao diện tiếng Việt và calorie adjustment linh hoạt.
- Lịch tuần, resolver precedence, Campaign create/snapshot/activate/rollover cơ bản.
- Kho bài tập seed local và tìm kiếm.
- Workout session snapshot, set UPSERT, rest timer, RPE, volume và history.
- Body metrics, TDEE/Macro, food log và tổng dinh dưỡng ngày.
- Pantry gram-only, expiration priority, meal proposal, grocery notice và confirm consumption idempotent.
- Assistant offline với calorie proposal preview/confirm; không lưu secret browser.
- Statistics cards và sync conflict protocol core.

### Chưa hoàn tất — ưu tiên P0

1. **D1 desktop/native:** chạy/fix SQLite migration/repository Rust tests; onboarding retry/error React tests; `cargo fmt/test/clippy`; Tauri desktop build. Rust toolchain chưa cài và owner đang ưu tiên web.
2. **Provider AI thật:** cấu hình BYOK trong OS credential store, provider adapter, streaming/timeout/retry/circuit breaker, JSON Schema/policy validation, prompt-injection/redaction tests. Web hiện chỉ có offline fallback.
3. **OneDrive sync thật:** authenticated encryption, key recovery/pairing, outbox files, folder/Graph transport, checkpoints, tombstone compaction, crash/out-of-order/clock-skew integration tests. Hiện chỉ có pure conflict engine.
4. **V1 import:** exporter bundle read-only, schema/checksum, profile selection, UUID mapping, dry-run/backup/apply/report và fixtures 0/1/multi-user. Chưa implement.

### Chưa hoàn tất — ưu tiên P1

1. Campaign lifecycle đầy đủ: pause/resume/cancel/reorder, start date tương lai, kết thúc sớm, timezone/DST và persistence migration/versioning.
2. Workout nâng cao: nhập duration thực tế, RIR/pain score, PR/estimated 1RM, sửa set, bỏ bài, focus mode và lịch sử chi tiết.
3. Exercise library đầy đủ: import dataset, custom exercise CRUD/media, filter nâng cao, sửa target sets/reps/rest và reorder bài.
4. Nutrition/pantry: dị ứng/chế độ ăn, custom foods, verified provenance, unit conversion ngoài gram, planned/eaten linkage, chỉnh bữa và meal plan nhiều ngày.
5. Statistics: biểu đồ, bộ lọc 7/30/90/custom, adherence, PR, calorie trend và định nghĩa current/longest streak theo calendar đầy đủ.

### Chưa hoàn tất — chất lượng/release

- E2E browser cho onboarding → schedule → workout → nutrition → stats; reload/recovery và malformed local data.
- Coverage report ≥80% chưa đo dù unit/UI suites đang pass.
- Accessibility audit, keyboard/focus, responsive QA và UX polish.
- PWA/service worker nếu yêu cầu web offline sau cold start; hiện domain data local nhưng asset offline chưa được chứng minh.
- LocalStorage schema migration/export/reset; hiện adapter web là development persistence, không phải production database.
- Security/threat tests, performance measurements và package/release evidence.

**Thứ tự đề xuất tiếp theo:** hoàn thiện P1 web UX/domain → browser E2E/coverage → local data migration/export → khi quay lại desktop: D1 native → provider AI → OneDrive sync → V1 import → Gate E/package.

## 23. Hoàn tất acceptance D1 native — 2026-11-21

**Quyết định:** Gỡ blocker Rust bằng toolchain project-local thay vì cài toàn hệ thống. Rust stable 1.100.0, Cargo, rustfmt, clippy và Tauri CLI 2.12.6 nằm dưới `.toolchains/` (được Git ignore). `bootstrap-tauri-local.ps1` tái lập toolchain và có tùy chọn `-Build`; dependency/build cache và installer đều ở trong project để có thể đóng gói lại offline sau khi cache đã đầy đủ.

**File sửa/tạo:** `.gitignore`, `bootstrap-tauri-local.ps1`, `web/src-tauri/Cargo.lock`, `web/src-tauri/icons/icon.ico`, `web/src-tauri/src/lib.rs`, `web/src-tauri/src/main.rs`, `web/src-tauri/build.rs`, `web/src/App.test.tsx`, `specs/021-desktop-local-first/tasks.md`, `nhatky.md`.

**Implementation/evidence:** Repository Rust dùng chung đường code với IPC; validate lại enum profile tại trust boundary; save profile và history snapshot trong cùng transaction. Test chứng minh fresh migration/rerun, save/get/update, đúng một profile, history tăng từng save và invalid input không đổi dữ liệu. React test chứng minh first-run onboarding, save thành công, reopen/edit và lỗi load có Retry. Đã bổ sung icon Windows bắt buộc và tạo NSIS installer tại `web/src-tauri/target/release/bundle/nsis/WorkoutSmartApp_0.1.0_x64-setup.exe` (2.57 MiB).

**Lệnh và kết quả:**

- Local Rust `cargo 1.100.0`, `rustc 1.100.0`; `cargo fmt --all` PASS.
- `cargo test --all-targets` → 4 tests PASS.
- `cargo clippy --all-targets -- -D warnings` → PASS.
- `npm.cmd test -- --runInBand` → 27 suites/90 tests PASS. Có warning `act(...)`/jsdom media cũ ở test social/music V1, không có failure.
- `npm.cmd run lint` → PASS; còn warning tương thích TypeScript 5.9.3 với parser ESLint hỗ trợ `<5.6.0`.
- `npm.cmd run build` → TypeScript + Vite PASS.
- `cargo tauri build` → release executable và NSIS bundle PASS; Tauri tự tải NSIS đã kiểm hash vào cache local.
- `git diff --check` → PASS; chỉ có cảnh báo LF/CRLF trên file cũ.

**Blocker:** Không còn blocker cho Gate D1. Chưa chạy installer tương tác/fresh-machine smoke test; việc này thuộc acceptance packaging/Gate E. Coverage ≥80%, E2E browser và warning test cũ vẫn chưa xử lý.

**Bước tiếp theo:** Tiếp tục phần P1 web theo checkpoint: đặc tả trước rồi hoàn thiện Campaign lifecycle (future start, pause/resume/cancel/reorder, early end, timezone/DST và persistence migration/versioning), sau đó chạy unit/UI/build evidence riêng.

## 24. D2 mở rộng — Campaign lifecycle và storage v2 — 2026-11-21

**Quyết định:** Bổ sung requirement EARS FR-022-009..014 trước code. Campaign state machine vẫn là pure TypeScript; phép toán ISO local date dùng UTC day-number để tránh sai duration khi runtime đi qua DST. Pause dùng lịch mặc định và resume kéo dài đúng số local dates; early completion/cancel active giữ hiệu lực ngày hiện tại rồi transition từ ngày kế tiếp. Reorder chỉ áp dụng queued Campaign và yêu cầu `campaignQueueVersion` hiện tại.

**File sửa/tạo:** `specs/022-workout-scheduling/spec.md`, `plan.md`, `tasks.md`; `web/src/domain/schedule.ts`, `schedule.test.ts`; `web/src/desktop/scheduleStore.ts`, `scheduleStore.test.ts`; `web/src/features/workspace/WorkoutWorkspace.tsx`, `WorkoutWorkspace.test.tsx`; `.gitignore`; `nhatky.md`.

**Implementation/evidence:** UI cho chọn future start, pause/resume, kết thúc sớm, hủy và lên/xuống queue. Browser adapter migrate idempotent key v1 sang schema/key v2, chỉ xóa legacy sau khi ghi v2; malformed JSON quay về initial state. Snapshot Campaign và lịch tuần được giữ qua migration. Installer NSIS đã rebuild sau thay đổi.

**Lệnh và kết quả:**

- Targeted Jest schedule/store/workspace → 3 suites/16 tests PASS.
- Full `npm.cmd test -- --runInBand` → 28 suites/100 tests PASS; warning `act(...)` và jsdom media cũ vẫn hiện nhưng không có failure.
- Coverage schedule + scheduleStore → 88.54% statements, 96.71% lines, 95.23% functions; đạt yêu cầu line coverage ≥80% cho module mới.
- `npm.cmd run lint` → PASS, còn warning parser TypeScript version đã biết.
- `npm.cmd run build` → TypeScript + Vite PASS.
- `cargo tauri build` bằng toolchain local → release/NSIS PASS; installer `web/src-tauri/target/release/bundle/nsis/WorkoutSmartApp_0.1.0_x64-setup.exe` 2.56 MiB.

**Blocker:** Không còn blocker cho phạm vi Campaign lifecycle web-first này. Sync/replay change set đa thiết bị vẫn thuộc D7; fresh-machine installer smoke test và timezone-change UX vẫn thuộc Gate E/P1 tiếp theo.

**Bước tiếp theo:** Tiếp tục P1 Workout nâng cao: đặc tả duration thực tế, RIR/pain, PR/e1RM, sửa set/bỏ bài và history detail; sau đó unit/UI/coverage/build evidence riêng.

## 25. D3 mở rộng — actual result, correction và history detail — 2026-11-21

**Quyết định:** Chốt phần D3 đã có trong worktree theo spec EARS FR-023-007..012 trước khi đi tiếp. Kết quả set phải đúng measure type của snapshot; correction dùng cùng identity `(exerciseId, setNumber)`, giữ `completedAt` và không khởi động lại rest timer. RPE/RIR/pain được validate trước persistence; history chỉ đọc snapshot/kết quả thực tế.

**File liên quan:** `specs/023-workout-execution/*`, `web/src/domain/workout.ts`, `web/src/desktop/workoutStore.ts`, `web/src/features/workout/WorkoutSessionView.tsx`, `web/src/features/workspace/WorkoutWorkspace.tsx` và tests.

**Evidence:** Targeted Jest workout domain/store/UI 3 suites/13 tests PASS. Coverage `workout.ts` + `workoutStore.ts`: 93,75% lines, 87,93% statements, 94,44% functions. Full suite sau regression Gate E: 31 suites/118 tests PASS. Lint/build/diff check và Tauri NSIS build PASS.

**Blocker:** Không còn blocker cho phạm vi FR-023-007..012. PR/e1RM, bỏ bài/focus mode và native relational workout tables chưa thuộc acceptance đã chốt của slice này; vẫn là P1/native follow-up.

**Bước tiếp theo:** Tiếp tục kho bài tập/custom exercise hoặc mở rộng Gate E browser acceptance; không coi D3 web adapter là SQLite production persistence.

## 26. Gate E browser slice — critical path, reload và accessibility — 2026-11-21

**Quyết định:** Dùng Playwright Chromium thật và axe cho critical path onboarding → workspace → sửa lịch → reload. Jest và Playwright có ranh giới test riêng. Runner E2E dùng Vite API trong process điều phối để luôn đóng dev server và trả exit code sạch trên Windows.

**Lỗi tái hiện và root cause:** Full Jest ban đầu fail vì thu nhầm `web/e2e/critical-path.spec.ts`; đã thêm `testPathIgnorePatterns`. Chromium sau đó treo ngay sau onboarding do `WorkoutWorkspace` gọi `rolloverCampaigns(loadSchedule(), today)` trong effect: mỗi lần load tạo object mới, khiến persist/render lặp vô hạn. Đã rollover trực tiếp trên React `state`, thêm regression test không persist khi không có transition. Selector schedule ban đầu ambiguous giữa exercise card và `<option>`; đã bổ sung role list/listitem và dùng locator semantic.

**File sửa/tạo:** `web/jest.config.cjs`, `web/src/features/workspace/WorkoutWorkspace.tsx`, `WorkoutWorkspace.test.tsx`, `web/e2e/critical-path.spec.ts`, `web/playwright.config.ts`, `web/scripts/e2e-server.mjs`, `web/scripts/run-e2e.mjs`, `web/package.json`, `specs/030-gate-e-quality/spec.md`, `specs/023-workout-execution/tasks.md`, `nhatky.md`.

**Lệnh và kết quả:**

- `npm.cmd test -- --runInBand` → 31 suites/118 tests PASS.
- `npm.cmd run test:e2e` → 1 Chromium test PASS trong 4,9 giây, exit code 0; axe không có violation `serious`/`critical`.
- `npm.cmd run lint` → PASS.
- `npm.cmd run build` → TypeScript + Vite PASS.
- `git diff --check` → PASS; chỉ còn warning LF/CRLF trên file cũ.
- Local `cargo tauri build` → release executable và NSIS installer PASS; bundle 2,57 MiB.

**Blocker:** Gate E tổng thể chưa hoàn tất. E2E mới phủ onboarding/schedule/reload; chưa phủ workout, nutrition, pantry, assistant, statistics, malformed recovery, desktop installer smoke, security/performance và coverage toàn bộ module.

**Bước tiếp theo:** Mở rộng browser E2E theo từng critical path còn lại và đo coverage tổng; song song đặc tả P1 exercise library/custom exercise trước code. Provider AI thật, OneDrive transport và V1 import vẫn cần secure native implementation riêng.

## 27. Hoàn tất D8 P1 — ranges, macro/trend và calendar streak — 2026-11-21

**Quyết định:** Bổ sung EARS FR-027-009..015 trước code. Range dùng ISO local date inclusive. Adherence được định nghĩa là tỷ lệ completed trên toàn bộ session đã bắt đầu trong khoảng; không suy đoán planned adherence vì lịch kế hoạch lịch sử chưa có snapshot riêng. Current streak cho phép chuỗi kết thúc ở tuần trước khi tuần hiện tại vẫn đang diễn ra và chưa đạt ba buổi.

**File sửa:** `specs/027-personal-statistics/spec.md`, `tasks.md`; `web/src/domain/statistics.ts`, `statistics.test.ts`; `web/src/features/statistics/StatisticsWorkspace.tsx`, `StatisticsWorkspace.test.tsx`; `nhatky.md`.

**Implementation/evidence:** Có preset toàn bộ/7/30/90/custom, weight đầu/cuối kỳ, calories và macro đã ăn, calorie trend accessible, completion adherence, current/longest streak và PR/e1RM cũ tương thích. Targeted Jest 2 suites/9 tests PASS; `statistics.ts` đạt 98,86% lines, 97,95% statements, 97,22% functions. Full Jest 31 suites/121 tests PASS; lint và TypeScript/Vite build PASS.

**Blocker:** Không còn blocker cho D8 web-first. Planned schedule adherence lịch sử cần daily plan snapshot/native schema riêng nếu bổ sung semantics đó; implementation hiện không bịa denominator từ template hiện tại.

**Bước tiếp theo:** D6 native: SecretStore, IPC không đọc secret, mock provider transport, schema/policy preview-confirm; sau đó D7 native sync và D29 import.

## 28. D6 native — BYOK, provider mock và controlled proposal — 2026-11-21

**Quyết định:** Gate C 026 được review không còn câu hỏi blocking. Provider chỉ là OpenAI endpoint compile-time cố định; browser không nhận secret. Native dùng `SecretStore` trait với keyring production/fake test, request context tối thiểu có redaction, SSE parser strict và proposal calorie phải qua policy deterministic + preview/confirm transaction. `lib.rs` được backup trước refactor tại `docs/backups/d6-native-2026-11-21/`.

**File chính:** migration `004_assistant.sql`; `src-tauri/src/assistant/{mod.rs,credentials.rs,provider.rs,proposals.rs,sse.rs}`; migration registry/lib IPC; `web/src/desktop/assistant.ts`; `AssistantWorkspace.tsx` và tests; Cargo manifest/lock; spec/tasks 026.

**Implementation:** Credential set/status/delete không có read-secret IPC; UI nhập key chỉ tồn tại trong Tauri và clear sau command. OpenAI request dùng rustls, fixed endpoint/model allowlist, finite timeout, bounded retry/Retry-After, cancellation, byte/text cap và SSE fragmented parser. Tool payload strict `deny_unknown_fields`; policy tính lại range từ profile. Pending proposal có TTL/version/idempotency; confirm revalidate và ghi profile history + sync outbox cùng transaction; reject/conflict không mutation.

**Lệnh/kết quả:** Cargo dependency fetch được owner cho phép vào toolchain project-local. `cargo test --all-targets` 22 tests PASS; `cargo fmt --check` PASS; `cargo clippy --all-targets -- -D warnings` PASS. Jest full 31 suites/122 tests PASS; lint/build PASS. `cargo tauri build` PASS, NSIS 3,50 MiB. `cargo llvm-cov --all-targets --summary-only`: provider 81,06% lines; toàn crate 70,42%, chưa đạt gate 80%.

**Blocker:** T026-11 giữ PARTIAL vì coverage toàn native chưa đạt 80%. T026-12 cần smoke OS Credential Manager không được ghi đè credential production; T026-13 cần API key/network do User chủ động cung cấp. Không chạy live OpenAI và không đọc `.env`.

**Bước tiếp theo:** D7 native sync schema/HLC/envelope encryption/folder transport và tests; sau đó tăng Rust coverage tổng, chạy OS-keyring smoke bằng namespace test riêng và mở rộng browser E2E.

## 29. D7 native partial — encrypted folder sync và UI — 2026-11-21

**Quyết định:** Triển khai selected-folder transport theo ADR 0003, không thêm Microsoft Graph/OAuth. Data key chỉ qua `SyncKeyStore`; browser không nhận key. Native picker dùng plugin dialog chính thức. D7 hiện chỉ đồng bộ bốn app document singleton (`schedule`, `workouts`, `nutrition`, `pantry`); chưa tuyên bố persistence quan hệ hoặc compaction quorum hoàn tất.

**Lỗi tái hiện/root cause đã sửa:** Publisher cũ mã hóa lại với nonce mới sau crash xảy ra giữa atomic rename và `mark_published`, làm cùng logical change bị `sync_immutable_conflict`. Retry hiện đọc envelope đã publish, xác thực/decrypt và so đúng device/sequence/change/change-set/payload trước khi đánh dấu published. Envelope nonce Base64 sai độ dài trước đây có thể panic tại trust boundary; hiện trả typed `sync_invalid_envelope`. Passphrase recovery ngắn bị reject trước khi tạo key để không để lại credential mồ côi. Lỗi manual sync được lưu dưới dạng sanitized error code.

**File chính:** `web/src-tauri/src/sync/*`, migration `005_sync_protocol.sql`, `lib.rs`, `Cargo.toml`/`Cargo.lock`; `web/src/desktop/sync.ts`; `web/src/features/settings/SyncSettings.tsx` và tests; navigation workspace; task 028. Backup file Rust trên 200 dòng nằm tại `docs/backups/d7-native-2026-11-21/`.

**Evidence:** Rust 35 tests PASS trước khi thêm hai test status/LWW cuối; targeted sync sau đó 6 tests PASS. Các test bao phủ HLC clock-backward/receive, crypto round-trip/tamper/wrong-key/unsupported/malformed nonce, recovery, atomic immutable publish, crash-after-rename retry, two-device temp-folder convergence, duplicate replay, sequence gap, corrupt quarantine, LWW delete chống stale resurrection, status sanitized và key deletion. React SyncSettings 2 tests PASS; TypeScript/Vite build PASS. Native dialog dependency đã khóa trong Cargo lock.

**Coverage:** `cargo llvm-cov --all-targets --summary-only` sau 35 tests đạt 66,81% lines toàn crate; riêng envelope 89,71%, HLC 98,67%, repository 72,22%, engine 52,35%. Vì toàn crate chưa đạt 80%, T028-15 vẫn PARTIAL.

**Blocker/phần còn lại:** Pending dependency chỉ có ý nghĩa sau native relational domains; compaction 180 ngày chưa có acknowledgement matrix từ mọi active device nên chưa được coi là safe/full; symlink/path-escape và fault injection ở mọi crash boundary chưa đủ. Windows Credential Manager smoke và two-device OneDrive thật vẫn lần lượt là `BLOCKED_ENVIRONMENT` và `BLOCKED_EXTERNAL_TWO_DEVICE_ONEDRIVE`. Chưa package lại vì ưu tiên hoàn thiện chức năng.

**Bước tiếp theo:** Review/approve Gate C Feature 029, ghi baseline checksum 19 Flyway migrations, rồi triển khai safe bundle preflight/import theo target schema khả dụng. Sau đó quay lại acknowledgement/compaction và tăng coverage trước Gate E/package.

## 30. Feature 029 checkpoint 1 — migration baseline và safe preflight đang làm — 2026-11-21

**Quyết định:** Không apply bundle V1 vào browser/localStorage và không bịa mapping khi target relational schema cho exercise/session/meal history chưa tồn tại. Tách lát độc lập đầu tiên thành: bảo vệ tính bất biến 19 Flyway migration và native ZIP preflight trước mọi SQLite mutation. Apply/backup/import domain vẫn bị chặn bởi T029-03.

**Đã hoàn tất có evidence:** Tạo SHA-256 baseline tại `specs/029-v1-import/v1-migration-sha256.txt` và script `web/scripts/verify-v1-migrations.ps1`. Lệnh `powershell.exe -NoProfile -ExecutionPolicy Bypass -File web/scripts/verify-v1-migrations.ps1` → PASS, đúng 19 migration và toàn bộ checksum khớp. Lần gọi script trực tiếp trước đó bị Windows Execution Policy chặn trước khi chạy; không thay policy hệ thống và đã dùng bypass chỉ cho process kiểm tra.

**Đang làm/chưa được tuyên bố pass:** Đã thêm module `web/src-tauri/src/v1_import.rs` và IPC picker/preflight. Reader dự kiến giới hạn container/entry/tổng giải nén/số entry/dòng JSONL, reject duplicate/path traversal/symlink/entry thừa, validate manifest allowlist và kiểm SHA-256/bytes/record count. Đã thêm golden/corrupt/traversal tests. Dependency `zip 2.6.1` đã được khóa và tải vào project-local Cargo cache sau khi owner cho phép network.

**Trạng thái kiểm chứng tại checkpoint:** Chưa chạy lại compile/test preflight sau khi tải xong crate `zip`; do đó T029-07 vẫn `IN_PROGRESS`, không coi code đã viết là implementation đạt acceptance. UI chọn profile/dry-run chưa được nối. Không có migration V1 nào bị sửa và chưa package lại.

**Bước tiếp theo:** Chạy `cargo fmt/test` mục tiêu cho `v1_import`, sửa compile/root cause nếu có; khi pass thì cập nhật nhật ký ngay trước khi nối UI dry-run/profile selection.

### Checkpoint 30.1 — native preflight compile/test — 2026-11-21

`cargo fmt --all` đã chạy thành công. `cargo test v1_import::tests -- --nocapture` → 2 tests PASS: bundle hợp lệ trả dry-run report với `canApply=false`; checksum mismatch, undeclared entry và `../` traversal đều bị reject bằng typed error. Không có SQLite mutation trong preflight.

T029-07 chuyển từ `IN_PROGRESS` sang `PARTIAL`: schema/checksum/path allowlist đã có evidence, nhưng duplicate raw ZIP name, symlink mode, oversize/line-limit và unsupported version cần test riêng trước PASS. Bước tiếp theo là nối native adapter + UI chọn file/render candidate profile; nút Apply phải giữ disabled với blocker `TARGET_RELATIONAL_SCHEMA_NOT_READY`.

### Checkpoint 30.2 — native dry-run UI — 2026-11-21

Đã thêm `web/src/desktop/v1Import.ts`, `V1ImportWorkspace.tsx` và tests; màn hình Cài đặt dùng native file picker, chạy preflight, render counts/exclusions và bắt User chọn đúng một candidate profile. Web mode không render bundle controls. Apply luôn disabled khi Rust trả `TARGET_RELATIONAL_SCHEMA_NOT_READY`; passphrase/credential không tham gia luồng này.

Lệnh: targeted Jest `SyncSettings` + `V1ImportWorkspace` → 2 suites/4 tests PASS; `npm.cmd run lint` PASS; `npm.cmd run build` PASS (54 modules). T029-14 là `PARTIAL_DRY_RUN_ONLY`, chưa có confirm/apply/report cuối vì target schema/backup chưa implement. Bước tiếp theo: full Rust/Jest/E2E regression, sau đó bổ sung malicious ZIP boundaries trước khi nâng T029-07 lên PASS.

### Checkpoint 30.3 — full regression lần 1 — 2026-11-21

- Full Jest → 33 suites/126 tests PASS.
- Playwright Chromium → 1/1 critical-path PASS trong 11,5 giây.
- ESLint PASS; TypeScript/Vite production build PASS.
- Rust full → 39 tests PASS; `cargo fmt --check` PASS.
- `cargo clippy --all-targets -- -D warnings` FAIL vì một `clippy::len-zero` tại preflight (`archive.len() == 0`). Đây là style warning được nâng thành error, không phải test failure; đã sửa root cause sang `archive.is_empty()` và cần chạy lại native checks trước khi checkpoint đạt.

### Checkpoint 30.4 — native regression sạch — 2026-11-21

Sau sửa `is_empty()`: `cargo fmt --all -- --check` PASS; `cargo test --all-targets` → 39 tests PASS; `cargo clippy --all-targets -- -D warnings` PASS. Checkpoint code hiện xanh, nhưng T029-07 vẫn PARTIAL cho tới khi có evidence duplicate ZIP name, oversized JSONL và unsupported manifest version. Không chạy Tauri package vì chức năng Apply/import domain chưa đủ.

### Checkpoint 30.5 — malicious ZIP boundary test đang sửa fixture — 2026-11-21

Đã thêm test duplicate name/unsupported version/JSONL line >2 MiB. Lần chạy đầu: 2 test preflight cũ PASS, test mới FAIL trước khi gọi importer vì `zip::ZipWriter` tự reject duplicate filename với `InvalidArchive("Duplicate filename: data/profiles.jsonl")` tại fixture builder. Đây là lỗi tạo fixture, không phải importer acceptance. Cần dùng API writer cho phép duplicate hoặc raw ZIP fixture rồi chạy lại; T029-07 vẫn PARTIAL.

### Checkpoint 30.6 — duplicate/version/line-limit evidence — 2026-11-21

Đã tạo duplicate-name fixture bằng cách ghi `data/profilex.jsonl` rồi patch raw ZIP local/central names sang `data/profiles.jsonl` (cùng độ dài), nên importer thực sự nhận archive có duplicate entry. `cargo test v1_import::tests -- --nocapture` → 3/3 PASS: golden dry-run; checksum/undeclared/traversal; duplicate/unsupported-version/JSONL line >2 MiB. T029-07 vẫn PARTIAL vì symlink mode và declared-size/zip-bomb metadata cần fixture riêng; code đã có cap nhưng chưa đủ evidence để nâng PASS.

### Checkpoint 30.7 — T029-07 safe preflight PASS — 2026-11-21

Đã bổ sung raw central-directory fixtures cho symlink mode và declared uncompressed size vượt cap; cả hai bị reject trước khi đọc payload. Manifest validation bổ sung UTC timestamp strict, unique profile ID và display-name length. `cargo test v1_import::tests -- --nocapture` → 5/5 PASS; `cargo clippy --all-targets -- -D warnings` PASS. Evidence hiện phủ golden, checksum/count, entry thừa, traversal, duplicate name, unsupported version, JSONL line cap, symlink và zip-bomb size metadata; T029-07 chuyển PASS. Apply/backup/domain mapping không nằm trong PASS này và vẫn bị T029-03 chặn.

### Checkpoint 30.8 — SQLite backup test lần 1 — 2026-11-21

Đã thêm module dùng `rusqlite::backup::Backup`, temp file, integrity check, migration metadata check, atomic rename và path guard chống backup nằm trong selected sync folder. Targeted run: sync-folder rejection PASS; preserve-data test FAIL tại bước flush vì Windows không cho `sync_all()` trên handle mở read-only (`v1_backup_failed: Không thể flush file backup`). Root cause đã sửa bằng handle write-capable. Utility được nối IPC `create_v1_import_backup` để không suppress dead-code warning; cần chạy lại test/clippy trước khi nâng trạng thái T029-09.

### Checkpoint 30.9 — verified SQLite backup partial — 2026-11-21

Sau sửa flush handle: `cargo test v1_import::backup::tests -- --nocapture` → 2/2 PASS; `cargo clippy --all-targets -- -D warnings` PASS. Test chứng minh backup giữ `app_document` marker, file final không còn prefix temp, mở read-only được và backup root nằm trong configured sync folder bị reject. T029-09 chuyển `PARTIAL_BACKUP_VERIFIED`; còn free-space estimate và fault injection trước/sau rename trước khi PASS. Backup command chưa được gọi từ UI và không tự chạy trong dry-run.

### Checkpoint 30.10 — full regression và coverage cuối lượt — 2026-11-21

Full native: `cargo fmt --check`, 44 Rust tests và clippy `-D warnings` đều PASS. Full frontend: 33 Jest suites/126 tests PASS, ESLint PASS, TypeScript/Vite build PASS; Playwright critical path gần nhất trong cùng lượt thay đổi là 1/1 PASS. Script checksum xác nhận 19 Flyway migration bất biến; `git diff --check` PASS, chỉ có warning LF/CRLF trên file cũ. Worktree dirty và các artifact chưa theo dõi được bảo toàn; không commit/clean/package.

`cargo llvm-cov --all-targets --summary-only` → 69,52% lines toàn crate (tăng từ 66,81% nhưng vẫn dưới Gate 80%). `v1_import.rs` đạt 84,44% lines; backup 76,27%; sync engine 58,01%; repository 76,77%. T028-15 và T029-17 vẫn PARTIAL; không dùng coverage module import để che coverage toàn native chưa đạt.

**Điểm dừng chức năng:** D7 selected-folder sync/app-document + Settings UI hoạt động với các giới hạn đã ghi ở mục 29. Feature 029 đã có immutable migration baseline, safe native bundle preflight PASS, dry-run/profile-selection UI và verified backup partial. Apply/import domain, exporter PostgreSQL, target relational schema, sync compaction quorum và Gate E coverage vẫn chưa hoàn tất. Tiếp tục ưu tiên các chức năng này trước khi package.

## 31. Bắt đầu hoàn thiện toàn bộ chức năng — native relational foundation — 2026-11-21

**Yêu cầu owner:** Bổ sung toàn bộ chức năng còn thiếu; để Gate E và đóng gói sau cùng. Tiếp tục cập nhật nhật ký theo từng checkpoint.

**Quyết định:** Ưu tiên Feature 031 để gỡ blocker chung của custom exercise, workout/nutrition native, V1 Apply và entity-level sync. Giai đoạn chuyển tiếp dùng projection-first: `app_document` vẫn là compatibility aggregate cho React, còn normalized SQLite tables được replace trong cùng transaction document + outbox. Không xóa adapter hiện tại trước khi typed repositories hoàn tất.

**Spec trước code:** Đã tạo `specs/031-native-domain-persistence/{spec,plan,data-model,tasks}.md` với EARS FR-031-001..010. Gate C không còn câu hỏi blocking cho projection-first; migration tiếp theo bắt buộc là append-only 006. Chưa viết migration/code ở checkpoint này.

**Bước tiếp theo:** Tạo migration 006 và projection module; test rollback/rebuild trước khi thêm custom exercise CRUD.

### Checkpoint 31.1 — migration/projection compile lần 1 — 2026-11-21

Đã viết migration append-only `006_domain_relational_projection.sql`, registry version 6, module `projection.rs`, hook transaction trong `documents::save` và rebuild khi `Database::open`. Lần `cargo test --all-targets` đầu chưa chạy test vì compile fail E0597: `MappedRows` trong `projection::rebuild` sống lâu hơn prepared statement ở biểu thức cuối block. Đã sửa bằng cách collect vào biến `rows` trước khi statement drop; chưa tuyên bố migration/projection PASS cho tới lần test tiếp theo.

### Checkpoint 31.2 — relational projection functional tests — 2026-11-21

Sau khi thay fixture schedule tối giản bằng aggregate schema v2 hợp lệ, 44 regression tests cũ PASS. Đã bổ sung projection hook cho remote sync upsert/delete và ba tests chuyên biệt: cả bốn aggregate tạo đúng relational rows; projection invalid rollback document + rows + outbox; database chỉ có migration 001–005 được upgrade lên 006 và rebuild idempotent khi reopen. Targeted projection 3/3 PASS; full native 47/47 PASS. Chưa chốt T031-08 cho tới khi clippy và coverage module mới đạt yêu cầu.

### Checkpoint 31.3 — Feature 031 relational foundation PASS — 2026-11-21

Đã bổ sung tests cho Campaign/exception, duration session, transactional clear/delete, measure conflict, nutrition âm và pantry thiếu food parent. Targeted projection 5/5 PASS; coverage run chạy 49 Rust tests PASS. `projection.rs` đạt 82,02% lines (85,73% regions), vượt yêu cầu module mới 80%; fmt và clippy `-D warnings` PASS ở lượt trước cùng code path. Toàn crate tăng lên 71,36% nhưng Gate E tổng vẫn để cuối.

Migration 006 là append-only; document, normalized projection và sync outbox commit/rollback cùng transaction. Reopen database v5 rebuild projection idempotent. T031-02..08 chuyển PASS. Đây là nền relational chuyển tiếp, chưa đồng nghĩa mọi UI đã dùng typed repository; bước tiếp theo là custom exercise CRUD/filter/target reorder rồi workout/nutrition mở rộng.

## 32. D2 mở rộng lần 2 — custom exercise và schedule editing — 2026-11-21

**Spec trước code:** Bổ sung FR-022-016..022 cho custom exercise create/edit/archive, combined filter, planned target edit/reorder và managed local media. Seed exercise không được sửa/xóa; custom đã tham chiếu dùng archive để bảo toàn history. Browser không được lưu arbitrary local media path.

**Trạng thái:** Chưa code ở checkpoint này. Thứ tự implementation: pure domain + tests → UI CRUD/filter/target/reorder → native managed media + migration append-only → full regression. Gate E vẫn để sau cùng.

### Checkpoint 32.1 — custom CRUD/filter/target/reorder — 2026-11-21

Đã bổ sung pure domain create/edit/archive custom exercise, bảo vệ seed, duplicate-name validation, combined filters, planned target edit theo reps/duration và reorder. UI mới tách thành `ExerciseLibrary` và `PlannedExerciseEditor`; archived custom không còn trong picker nhưng metadata vẫn ở aggregate/history. Targeted domain/UI/workspace → 4 suites/22 tests PASS. Lint lần đầu fail một `prefer-const` trong test, đã sửa; lint và production build 56 modules PASS.

Phần này chưa chốt toàn bộ FR-022-016..022 vì managed local media chưa triển khai và normalized projection chưa giữ `archivedAt/mediaId`. Bước tiếp theo là migration 007 + native media importer, sau đó full regression/coverage.

### Checkpoint 32.2 — D2 custom exercise/media PASS — 2026-11-21

Đã thêm migration append-only 007 cho `exercise_media` và cột archive/media của exercise; importer native chỉ nhận file local canonical 1 byte–25 MiB thuộc allowlist JPG/PNG/WebP/GIF/MP4, định danh SHA-256, copy bằng temp + flush + atomic rename vào app-data managed storage và chỉ trả asset ID cho React. UI custom exercise hỗ trợ chọn media trong Tauri, không lưu arbitrary path trong browser. Projection giữ đúng `source=custom`, `archivedAt`, `mediaId`; seed vẫn được bảo vệ và archived item không xuất hiện trong picker mới.

Regression bổ sung phủ missing/directory/empty/unsupported/oversized, toàn bộ media type không phân biệt hoa thường, import idempotent và projection archive/media. Full native 53 tests PASS; clippy `-D warnings` PASS. Coverage: `exercise_media.rs` 84,85% lines, `projection.rs` 82,49%; toàn native 71,57% nên Gate E tổng vẫn để sau. Full frontend 35 suites/134 tests PASS; ESLint và TypeScript/Vite build 57 modules PASS. Tất cả task mở rộng D2 chuyển PASS; chưa package.

**Bước tiếp theo:** Hoàn thiện workout execution còn thiếu (skip/focus/reorder/substitute và PR), giữ snapshot history bất biến; sau đó nutrition/pantry và V1 Apply. Gate E/package tiếp tục để cuối.

## 33. D3 mở rộng — điều khiển workout session — 2026-11-21

**Spec trước code:** Đã thêm FR-023-013..017 cho execution order, skip, persisted focus và substitution audit. `snapshot` lúc bắt đầu tiếp tục bất biến; mọi thay đổi trong buổi được biểu diễn bằng metadata/audit riêng. Replacement bắt buộc active, cùng measure type và không trùng bài hiệu lực trong session. PR/e1RM đã có evidence PASS ở Feature 027 nên không triển khai trùng.

**Trạng thái:** Chưa code ở checkpoint này. Bước tiếp theo: pure domain + backward-compatible defaults/tests, sau đó UI và normalized projection. Gate E/package để sau cùng.

### Checkpoint 33.1 — workout execution domain — 2026-11-21

Đã thêm metadata backward-compatible `executionOrder`, `skippedExerciseIds`, `focusedExerciseId` và substitution audit; session cũ thiếu field vẫn được suy ra từ snapshot. Reorder/skip/focus không mutate start snapshot. Skip bị từ chối sau khi bài có hiệp. Substitution bị từ chối nếu bài gốc đã có hiệp, replacement archived/khác measure/trùng session; target sets/reps-duration/rest được copy và actual set ghi theo replacement ID.

Targeted `workout.test.ts` → 10/10 PASS. Chưa chốt task vì UI và relational projection adjustment chưa có. Bước tiếp theo: nối control accessible vào session view, persistence reload test, rồi migration/projection append-only.

### Checkpoint 33.2 — D3 execution controls PASS — 2026-11-21

Đã nối reorder, skip/restore, persisted focus và same-measure substitution vào session UI. Nút mutation bị khóa trong lúc save để tránh handler sau dùng state cũ; test đầu tiên đã tái hiện race click restore→focus và implementation hiện serialize thao tác qua trạng thái `saving`. Lịch sử hiển thị rõ replacement và bài gốc. Store reload giữ execution metadata/audit, còn session cũ không có field vẫn dùng snapshot order mặc định.

Migration append-only 008 thêm `session_exercise_execution` và focused slot; projection validate execution order là hoán vị snapshot, skipped/focus parent, substitution measure/effective uniqueness, completed set theo effective target, rồi commit cùng document/outbox. Invalid order rollback toàn workout projection. Start snapshot table không bị rewrite theo substitution.

Evidence: full native 53 tests PASS; fmt check và clippy `-D warnings` PASS. `projection.rs` 82,42% lines; toàn native 71,83% nên Gate E tổng còn để cuối. Full frontend 35 suites/141 tests PASS; lint/build PASS. Targeted 19 tests; `workout.ts` 93,90% lines/80% branches, `workoutStore.ts` 100% lines. Lần full Jest đầu 140/141 do matcher không ghép text qua `<strong>` dù DOM đúng; đổi assertion sang `li.textContent`, rerun sạch. Task mở rộng D3 chuyển PASS; chưa package.

**Bước tiếp theo:** Đối chiếu D4 nutrition và D5 pantry với plan, bổ sung các flow còn thiếu trước khi mở V1 Apply. Gate E/package tiếp tục để sau cùng.

## 34. D4/D5 mở rộng — nutrition policy và meal lifecycle — 2026-11-22

**Audit:** D4/D5 nền đã PASS cho TDEE, body metric, food per-100g, eaten meal, pantry gram-only và single-meal proposal. Gap theo plan còn custom food/provenance, conversion có nguồn, dị ứng/chế độ ăn, planned→eaten, chỉnh portion và meal plan nhiều ngày. Xác nhận meal hiện chỉ lưu pantry, chưa ghi eaten meal atomically.

**Spec trước code:** Đã bổ sung FR-024-010..013 và EARS D5 cho các gap trên. Quyết định không dùng conversion chung hoặc coi food thiếu allergen metadata là an toàn. Native cần batch document transaction để pantry và nutrition commit/rollback cùng nhau; browser fallback phải validate toàn bộ trước khi ghi cache.

**Trạng thái:** Chưa code ở checkpoint này. Thứ tự: domain models/policy → custom food và meal planning UI → native batch transaction/projection → regression/coverage. Gate E/package tiếp tục để cuối.

### Checkpoint 34.1 — nutrition/pantry domain — 2026-11-22

Đã thêm custom food provenance/verified/archive, food-specific conversion, nutrition policy allergen/diet và planned→eaten nutrition snapshot. Planner strict chỉ dùng food verified có allergen/diet metadata; item thiếu metadata tạo `needs_input`, item bị policy chặn không được chọn. Multi-day planner reservation không dùng quá tổng tồn, giới hạn 1–14 ngày; chỉnh portion tính lại macro và chặn vượt stock. Pure confirm trả đồng thời pantry + nutrition và retry cùng idempotency key giữ nguyên cả hai state.

Targeted nutrition/pantry domain → 2 suites/14 tests PASS. Chưa chốt task vì store migration/UI và native batch transaction/projection chưa có. Bước tiếp theo: normalize state cũ, nối custom food/policy/multi-day UI, rồi IPC batch atomic.

### Checkpoint 34.2 — D4/D5 nutrition policy và meal lifecycle PASS — 2026-11-22

Đã hoàn thiện custom food create/edit/archive với provenance, verified metadata và conversion riêng theo food; nutrition policy local cho dị ứng/chế độ ăn; meal plan deterministic 1–14 ngày, reservation không vượt tổng tồn, chỉnh portion có kiểm tra reservation toàn plan và trạng thái `needs_input`. Xác nhận bữa đã ăn giữ stable meal/plan ID, nutrition snapshot và dùng `save_documents` để nutrition + pantry + hai outbox record commit/rollback trong cùng native transaction. Browser cache chỉ đổi sau khi batch native thành công.

Migration append-only 009 bổ sung metadata food, nutrition policy, planned/eaten meal lifecycle và pantry meal plan. Projection native validate provenance/conversion/policy/lifecycle, giữ archive/snapshot và rollback cả batch khi pantry invalid; backup trước refactor nằm tại `docs/backups/d45-nutrition-lifecycle-2026-11-22/`. Thống kê được sửa để loại planned meal và dùng immutable eaten snapshot thay vì tính lại từ food đã sửa.

Evidence: targeted 5 suites/21 tests PASS; full frontend 35 suites/150 tests PASS; ESLint và TypeScript/Vite build 58 modules PASS. Full native 54 tests PASS; fmt check và clippy `-D warnings` PASS. Coverage `projection.rs` 81,99% lines; tổng native 72,10% nên Gate E tổng vẫn để cuối. Tasks mở rộng 024/025 chuyển PASS; chưa package.

**Bước tiếp theo:** Hoàn thiện V1 Apply/backup/report trên relational schema hiện đã đủ, sau đó đóng các gap sync và Gate E coverage/E2E trước khi package Tauri cuối cùng.

## 35. Feature 029 và advanced workout snapshots — 2026-11-22

**Spec trước code:** Bổ sung FR-023-018..019 cho target từng hiệp và `normal/warm_up/drop_set`. `warm_up` không tính training volume; `drop_set` không khởi động rest timer. Backup refactor projection nằm tại `docs/backups/d3-advanced-sets-2026-11-22/`.

**Implementation:** Migration append-only 010 lưu metadata/id-map/domain-run import; migration 011 lưu target từng hiệp cho template và immutable session snapshot, cùng `completed_set.set_type`. Importer native preflight lại checksum/count/bytes ngay trước apply, backup SQLite, chọn profile explicit, stable UUID, apply profile/body/exercise/template/session/set/food/meal và outbox idempotent. Golden fixture xác nhận `warm_up` được giữ ở cả ba bảng relational; FK check sạch. UI hiển thị/chọn set type, advanced target và report apply.

Exporter V1 độc lập nằm trong `backend/v1-exporter`: Java 17/JDBC chỉ dùng cho nguồn PostgreSQL V1, không là runtime V2. Maven offline package và 2 unit tests PASS; fat JAR được tạo. Docker Desktop engine không hoạt động nên Testcontainers/fixture PostgreSQL V1–V19 giữ `BLOCKED_ENVIRONMENT_DOCKER`; không tuyên bố exporter integration PASS.

**Evidence:** Targeted Jest workout 11/11 PASS; targeted Rust projection/import 2/2 PASS. Full frontend 35 suites/152 tests, ESLint, TypeScript/Vite build PASS. Full native 56 tests, fmt và clippy `-D warnings` PASS. `cargo llvm-cov --all-targets --summary-only`: projection 81,80%, importer apply 85,97%, toàn crate 74,71%; Gate E coverage vẫn chưa đạt 80%. Maven offline 2/2 tests và package PASS, có warning shade META-INF/module-info không là build failure.

**Bước tiếp:** Hoàn thiện pending dependency, path security, crash recovery và device retirement/compaction của sync; sau đó tăng coverage/E2E Gate E. Chưa package Tauri.

## 36. D7 sync hardening và lifecycle — 2026-11-22

### 36.1. Quyết định và spec trước code

- Bổ sung FR-028-025: ACK phải được mã hóa, chỉ ACK domain sequence và không tạo vòng lặp ACK-của-ACK.
- Bổ sung FR-028-026: selected-folder transport phải từ chối symlink, protocol mismatch, path traversal và tên/identifier không canonical.
- Giữ `app_document` là compatibility aggregate hiện tại. Pending dependency có nghĩa cho dependency chéo aggregate, cụ thể pantry tham chiếu food từ nutrition; không tắt foreign key và không nhảy checkpoint.
- Compaction tombstone dùng exact quorum theo `(observer device, source device, delete sequence)`, không coi việc chỉ có checkpoint row là đủ ACK.
- Trước khi refactor hai file trên 200 dòng, đã tạo backup và kiểm tra SHA-256 trùng nhau tại `docs/backups/d7-sync-lifecycle-2026-11-22/`.

### 36.2. File và migration

- Thêm migration append-only `web/src-tauri/migrations/012_sync_ack_lifecycle.sql` và registry module `m012_sync_ack_lifecycle.rs`.
- `sync_entity_heads` có `winner_sequence`; thêm `sync_device_ack` và `sync_local_ack_state`.
- `sync/folder_transport.rs`: canonical identifier, protocol v1 verification, symlink/non-file rejection, temp cleanup khi flush/rename lỗi, scan chỉ nhận tên envelope canonical.
- `sync/repository.rs`: ACK/lifecycle envelope, device discovery, retirement idempotent, exact ACK vector, pending dependency không lưu plaintext payload, xóa pending cùng transaction apply.
- `sync/engine.rs`: canonical selected path, chặn local device đã retire, retry pending, quarantine payload lỗi, enqueue ACK, compaction quorum chính xác.
- `desktop/sync.ts` và `SyncSettings.tsx`: hiển thị số dependency đang chờ, danh sách thiết bị và thao tác retire có xác nhận.

### 36.3. Lệnh và kết quả

- `cargo test sync::folder_transport::tests -- --nocapture` → 4/4 PASS: immutable/idempotent publish, database-parent rejection, protocol/identifier rejection, malformed/non-file scan rejection.
- `cargo test sync::tests -- --nocapture` → 9/9 PASS sau khi sửa hai root cause phát hiện bởi test: device chưa được khởi tạo khi chỉ configure, và source device phải được coi là implicit self-ACK cho sequence do chính nó phát.
- `cargo test sync::tests::pantry_dependency_stays_pending_until_food_parent_exists -- --nocapture` → PASS. Lần đầu: pending=1, checkpoint=0, pantry chưa mutation. Sau khi food parent xuất hiện: pending=0, checkpoint=1, pantry apply thành công.
- `npm.cmd test -- --runInBand` → 35 suites/152 tests PASS; `npm.cmd run lint` PASS; `npm.cmd run build` PASS, 58 modules.
- `cargo test --all-targets` → 62/62 tests PASS; `cargo clippy --all-targets -- -D warnings` PASS.
- Lần `cargo fmt --check` đầu phát hiện diff format trong `sync/engine.rs` và `sync/tests.rs`; đã chạy `cargo fmt`, sau đó `cargo fmt --check` PASS. Không che giấu lần fail đầu.
- `cargo llvm-cov --all-targets --summary-only` → 62 tests PASS, toàn native 75,38% lines; `sync/engine.rs` 65,84%, `sync/repository.rs` 79,15%, `projection.rs` 81,80%.
- Security regression quét toàn bộ selected folder và xác nhận không có `.db/.sqlite/-wal/-shm`, plaintext domain marker hoặc raw 32-byte data key.

### 36.4. Trạng thái và blocker

- T028-08, T028-11, T028-12 và T028-14 chuyển PASS theo evidence trên.
- T028-09 vẫn PARTIAL: đã có atomic publish, retry sau rename và temp cleanup; còn cần fault injection có kiểm soát tại các biên write/flush/rename/mark-published/apply/checkpoint.
- T028-15 vẫn PARTIAL vì coverage toàn native 75,38% < 80%.
- Windows OS credential smoke vẫn `BLOCKED_ENVIRONMENT`; two-device OneDrive thật vẫn `BLOCKED_EXTERNAL_TWO_DEVICE_ONEDRIVE`. Test temporary-folder không được dùng thay evidence thật.
- Chưa chạy package Tauri; tuân thủ yêu cầu đóng gói sau cùng.

### 36.5. Bước tiếp

1. Bổ sung fault-injection crash boundaries cho publisher/apply/checkpoint và chốt T028-09.
2. Tăng Rust coverage tập trung vào `assistant`, `sync/engine`, `sync/key_store`, `lib` để đạt Gate E ≥80%.
3. Mở rộng browser E2E cho workout, nutrition/pantry, assistant preview/confirm, import dry-run/apply và sync Settings.
4. Chỉ sau khi Gate E pass mới build/package Tauri và lập bộ bàn giao.

### 36.6. Đồng bộ checkbox task — 2026-11-22

Theo yêu cầu owner, đã bổ sung cột `Xong` và tích `[x]` cho các task có evidence hoàn thành trong `specs/026-assistant-preview-confirm/tasks.md`, `specs/028-sync-protocol-core/tasks.md`, `specs/029-v1-import/tasks.md` và `specs/031-native-domain-persistence/tasks.md`. Các task `PARTIAL`, `BLOCKED`, `NOT_STARTED`, `READY_FOR_REVIEW` hoặc mới chỉ đạt app-document/fake-store vẫn giữ `[ ]`. Riêng T029-13 được tích vì đúng phạm vi task import + outbox transaction đã có integration evidence; suffix `PASS_APP_DOCUMENT_OUTBOX` ghi rõ boundary implementation, không phải blocker của task này. Các danh sách V2 021–025 và 027 đã được tích từ các checkpoint trước nên không sửa lại.

## 37. D7 fault-injection crash recovery — 2026-11-22

**Quyết định:** Đóng gap T028-09 bằng failpoint chỉ dùng trong test trên cùng production path, không thêm hành vi giả vào release. Publisher dọn temp stale theo đúng `changeId` trước retry; final envelope vẫn immutable. Apply giữ domain mutation, applied-change và checkpoint trong một transaction; lỗi sau commit được phục hồi bằng duplicate replay idempotent.

**File:** `web/src-tauri/src/sync/folder_transport.rs`, `engine.rs`, `repository.rs`, `tests.rs`; task `specs/028-sync-protocol-core/tasks.md`. Backup SHA-256 trùng source trước sửa tại `docs/backups/d7-fault-injection-2026-11-22/`.

**Evidence:** 11 biên được inject: temp create, write, flush, rename, trước/sau mark-published, trước/sau domain apply, trước/sau checkpoint và sau commit. Targeted sync 24/24 PASS. Full native 65/65 PASS; `cargo fmt --check` PASS; lần clippy đầu fail do mọi variant có cùng tiền tố `After`, đã đổi tên root cause rồi `cargo clippy --all-targets -- -D warnings` PASS. `cargo llvm-cov --all-targets --summary-only` chạy lại 65 test: toàn native 75,96% lines; `repository.rs` 81,57%, `engine.rs` 68,07%, `folder_transport.rs` 75,35%.

**Trạng thái:** T028-09 chuyển PASS. T028-15 vẫn PARTIAL vì coverage toàn native 75,96% < 80%. Không package ở slice này.

**Bước tiếp theo:** Tăng coverage native tập trung vào `assistant`, `sync/engine`, `sync/key_store` và command boundary `lib.rs`; sau đó mở rộng browser E2E các hành trình workout, nutrition/pantry, assistant, import và sync trước package cuối.

## 38. Gate E native coverage ≥80% — 2026-11-22

**Quyết định:** Tăng coverage bằng test policy/error/recovery/API có giá trị, không loại file hoặc thêm ignore coverage. Assistant test bổ sung strict proposal policy cho toàn bộ activity/goal/sex branch, schema/key/expiry/corrupt-storage, credential/status/request validation/cancel và SSE malformed/oversize/completion/provider-failure. Sync test bổ sung public API configure/status/run/recovery/retire-validation/compaction/disable.

**File:** `web/src-tauri/src/assistant/mod.rs`, `assistant/proposals.rs`, `assistant/sse.rs`, `sync/tests.rs`; task 026/028/029. Backup source trước sửa tại `docs/backups/gate-e-native-coverage-2026-11-22/`.

**Lệnh/kết quả:** Targeted assistant 19/19 PASS; targeted public sync API PASS. `cargo llvm-cov --all-targets --summary-only` chạy 75/75 test PASS và đạt **80,58% lines toàn native**. Assistant aggregate đạt 87,60% lines (`mod.rs` 90,93%, `proposals.rs` 91,76%, `provider.rs` 81,06%, `sse.rs` 100%, credential adapter OS 38,10%). `sync/mod.rs` đạt 100%; `engine.rs` 70,63%. Lượt cuối `cargo fmt --check`, `cargo test --all-targets` 75/75 và `cargo clippy --all-targets -- -D warnings` đều PASS.

**Trạng thái:** T026-11, T028-15 và T029-17 chuyển PASS theo đúng phạm vi coverage/test của task. T026-12/13 và T028-16/17 vẫn là blocker external thật; không dùng fake store/temp folder thay evidence đó. T029 exporter integration/Docker/real PostgreSQL vẫn ở task riêng và chưa được đóng. Chưa package.

**Bước tiếp theo:** Mở rộng Chromium E2E cho workout, nutrition/pantry, assistant preview-confirm, V1 import và sync Settings; sau đó rà task V1 import còn stale/thiếu fault evidence trước packaging cuối.

## 39. Gate E browser customer journeys — 2026-11-22

**Spec trước test:** Bổ sung E030-FR-007..011 và E030-NFR-008..009 cho workout snapshot/history, nutrition/pantry planned→eaten, assistant preview-confirm và boundary browser không nhận secret/sync/import native.

**Implementation:** Thêm `web/e2e/customer-journeys.spec.ts` với onboarding hồ sơ đầy đủ, storage isolation, page-error watcher, role/label locators và axe. Test pantry kiểm tra trực tiếp persistence boundary: hai meal snapshot, một eaten snapshot, consumed idempotency key và stock chỉ giảm sau confirm.

**Lệnh/kết quả:** Lượt E2E đầu 2/4 PASS: workout fail vì selector `Bỏ qua` ghép cả `Bỏ qua bài`; nutrition fail vì assertion giả định planned meal phải hiển thị `Bữa 2` dù meal plan có snapshot mealNumber riêng/ngày riêng. Đã đổi selector exact và assertion sang persisted eaten invariant. Lượt cuối `npm.cmd run test:e2e` → Chromium 4/4 PASS. `npm.cmd test -- --runInBand` → 35 suites/152 tests PASS; `npm.cmd run lint` PASS; `npm.cmd run build` PASS (58 modules). Warning Playwright `NO_COLOR`/`FORCE_COLOR` không phải test failure.

**Trạng thái:** Browser critical path hiện phủ chức năng khách hàng cốt lõi và desktop-only security boundary. Native picker/import và sync thật không thể chạy trong browser suite; các acceptance đó giữ ở native/external tasks. Chưa package.

**Bước tiếp theo:** Audit Feature 029 task còn stale: review Gate C, stable UUID multi-user, backup disk-space/failure, crash/cancel/partial recovery và forbidden-data scan. Hoàn thiện phần có thể tự động local trước khi package.

## 40. Feature 029 Gate C và V1 import hardening — 2026-11-22

**Spec/review:** Gate C được review tại `specs/029-v1-import/review.md`, chốt bundle/mapping/limits/backup/state machine với ambiguity blocking = 0. T029-01 chuyển PASS; PostgreSQL/Docker/media thật vẫn giữ external blocker.

**Implementation:** Exporter thêm recursive forbidden-key guard trước khi tạo bundle. Importer bổ sung multi-user selection/stable UUID test, Windows free-space preflight (`2 × database size + 16 MiB`), typed low-disk failure, cancel command/UI và failpoint ở RunRecorded/ProfileSaved/DocumentsSaved/BeforeFinalize/Finalized. Abrupt crash giữ run `applying`; controlled fault là `partial`; cancel là `cancelled`; mọi retry giữ backup path và không duplicate mapping/history/outbox. Script `verify-v1-migrations.mjs` khóa đúng 19 checksum baseline.

**File/backup:** `backend/v1-exporter/.../BundleWriter.java`, `BundleWriterTest.java`; `web/src-tauri/src/v1_import.rs`, `v1_import/apply.rs`, `v1_import/backup.rs`, `lib.rs`; adapter/UI/test React; `web/scripts/verify-v1-migrations.mjs`; backup trước sửa tại `docs/backups/v1-import-hardening-2026-11-22/`.

**Lệnh/kết quả:** Targeted crash/cancel PASS; full Rust 78/78 PASS; fmt và clippy `-D warnings` PASS. Full React 35 suites/153 tests, lint, build và Chromium 4/4 PASS. Maven offline exporter 3/3 PASS sau khi chạy ngoài sandbox với local Maven repository; lần trong sandbox trước đó không đọc được dependency jar và không được che giấu. Migration scan 19/19 SHA-256 PASS. `cargo llvm-cov --all-targets --summary-only` đạt **81,05% lines** toàn native.

**Trạng thái:** T029-08/09/15/16 chuyển PASS. T029-04/06 còn Docker blocker; T029-18/19 còn source thật blocker.

## 41. Gate E local release và NSIS 2.0.0 — 2026-11-22

**Spec trước package:** Bổ sung E030-REL-001..003: version 2.0.0 đồng nhất, icon Windows, production build, hash/kích thước và không giả nhận fresh-machine acceptance.

**Implementation/file:** Đồng bộ `2.0.0` trong `web/package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `Cargo.lock`, `tauri.conf.json`; bundle dùng `icons/icon.ico`. Tạo hướng dẫn bàn giao `docs/releases/WorkoutSmartApp-2.0.0.md`.

**Lệnh/kết quả:** `cargo tauri build` PASS, production Vite build 58 modules và release Rust hoàn tất; NSIS tạo `web/src-tauri/target/release/bundle/nsis/WorkoutSmartApp_2.0.0_x64-setup.exe`, 4.116.866 bytes. PE ProductVersion/FileVersion = 2.0.0. SHA-256 = `1893072102D1D703FFF4E7E0D5C6F7E317D8B4926475BB0708271EB479A9C81A`. `git diff --check` PASS, chỉ có warning line-ending của file user có sẵn.

**Blocker/giới hạn:** Authenticode = `NotSigned`; chưa chạy installer tương tác trên máy Windows sạch. Windows credential/live provider, two-device OneDrive và PostgreSQL/media thật vẫn cần môi trường/credential do User cung cấp. Không tự deploy, sign hoặc dùng secret.

**Startup smoke không được tính PASS:** Đã thử chạy binary release ẩn 5 giây với `APPDATA/LOCALAPPDATA` trỏ vào `target/release-smoke-appdata`. Tiến trình vẫn sống nhưng chỉ WebView cache xuất hiện, không có `workoutsmart.db`; Tauri `app_data_dir` trên Windows không tuân theo phép cô lập này như giả định. Test dừng với exit 1 và đúng PID đã được terminate. Không đọc đường dẫn app-data thật và không dùng lượt này làm fresh-machine/database evidence; lần smoke tiếp theo phải chạy trong Windows Sandbox/VM sạch.

**Bước tiếp theo:** Khi có môi trường phát hành, ký code + timestamp, kiểm hash, chạy fresh-machine install/uninstall và các acceptance external nêu trên; nếu không, artifact hiện tại là bản local automated release đã kiểm chứng.

## 42. Customer-ready hardening — keyring, all-domain sync và PostgreSQL fixture — 2026-11-22

**Quyết định:** Tự gỡ mọi blocker có thể xử lý local; không dùng credential thật. Credential smoke dùng account UUID riêng và luôn delete. Sync acceptance dùng hai SQLite database/tạm folder nhưng kiểm đủ bốn aggregate cùng relational projection. Exporter acceptance dùng PostgreSQL 16 container với dữ liệu giả và cleanup trong `finally`.

**Implementation:** `KeyringSecretStore`/`KeyringSyncKeyStore` có default production và test account cô lập. Thêm ignored release-device smoke cho assistant/sync credential. Thêm `sync/domain_integration_tests.rs` đồng bộ schedule→nutrition→workouts→pantry, xác nhận document equality, relational rows và idempotent applied changes. Exporter thêm `V1PostgresIntegrationTest`: áp dụng nguyên trạng 19 migration, tạo role read-only, kiểm 0/1/2 user, excluded auth/social/admin và forbidden key. Fixture phát hiện root bug `PreparedStatement.getParameterMetaData()` không suy ra timezone placeholder; sửa `Queries` bind theo số placeholder trong SQL allowlist.

**Lỗi và xử lý:** Testcontainers Java hai lần không nhận Docker named pipe dù CLI hoạt động; chuyển sang Docker fixture do PowerShell quản lý. Lượt Docker đầu compile fail do còn reference `POSTGRES`; container được cleanup, sửa sang `adminConnection`. Lượt hai chạy đủ migration nhưng exporter fail `could not determine data type of parameter $1`; sửa root cause rồi lượt ba PASS. Không che giấu các lượt fail.

**Evidence:** All-domain sync integration PASS; full native 79 PASS + 2 ignored, không failure; hai ignored Windows keyring smoke chạy explicit 2/2 PASS và xóa credential. Coverage cuối 80,48% lines. Frontend 35 suites/153 tests, lint/build và Chromium 4/4 PASS. Docker PostgreSQL fixture V1–V19 + exporter 0/1/multi/read-only/forbidden-data 1/1 PASS và container không còn. T029-04/06, T028-02/05/07/10/16 và T026-12 chuyển PASS.

**Artifact cuối:** NSIS 4.116.296 bytes, SHA-256 `0432C21F7D2346EE700B8B26EDEC1751618133942BE426A4C352A4808C778E18`; exporter fat JAR 3.679.251 bytes, SHA-256 `A08E3F2651D4A5EF6E0B4F0E28820CF20CB0A6CEE53AE821EED898ADCDA52D11`.

**Bộ bàn giao:** `artifacts/WorkoutSmartApp-2.0.0-customer.zip`, 7.421.738 bytes, SHA-256 `03E35AEC9EBA180FACB1FF18E267E92486A8B0997F70EB1FE68FF6440619117C`; chứa installer, exporter JAR, release guide và checksum manifest.

**Blocker thật còn lại:** Không có certificate ký code/timestamp; không có Windows Sandbox/VM sạch để tránh ghi đè registry bản cài hiện hữu; live provider cần API key/network; OneDrive convergence cần hai thiết bị; real V1/media cần source do User cấp. Không tự tạo cert giả hoặc dùng dữ liệu khách hàng để né blocker.

## 43. Dọn workspace và chỉ giữ bản người dùng mới nhất — 2026-11-22

**Quyết định:** Chỉ giữ artifact người dùng `WorkoutSmartApp_2.0.0_x64-setup.exe` và sidecar SHA-256. Giữ source hiện hành, 19 migration bất biến và `.env.docker` không đọc/không đụng. Toolchain có thể tải lại bằng bootstrap nên được xem là cache sau khi release đã chốt.

**Đã xóa:** prototype .NET chỉ còn `bin/obj`; `.dotnet-local`, `.nuget-local`; installer 0.1.0; test-results/release-smoke; Maven/Vite/Cargo output; `node_modules`; `.toolchains`; backup kỹ thuật; customer ZIP trùng lặp và exporter JAR giao kèm. Tổng dung lượng giải phóng lớn nhất là Rust target khoảng 26,04 GB và toolchain khoảng 3,12 GB, cộng cache/output khác hơn 0,5 GB.

**Đã giữ:** `artifacts/WorkoutSmartApp_2.0.0_x64-setup.exe`, 4.116.296 bytes, SHA-256 `0432C21F7D2346EE700B8B26EDEC1751618133942BE426A4C352A4808C778E18`; checksum sidecar và release guide. Installer/JAR được hash-verify trước khi xóa build directories; bản installer cuối không thay đổi.

**Khôi phục:** Các cache/build output đã xóa không đưa vào thùng rác nhưng có thể tái tạo từ source/package lock và `bootstrap-tauri-local.ps1`. Prototype .NET không có source nên artifact cũ đã bị loại theo yêu cầu chỉ giữ bản ổn định.

## 44. Loại bỏ V1 import và phát hành desktop 2.1.0 — 2026-11-22

**Spec trước code:** Tạo Feature 032 với EARS tiếng Việt; cập nhật General Specification lên 2.1.0, retire UC/FR import V1 và ADR 0004. Giữ nguyên migration SQLite 010 để database đã nâng cấp vẫn mở được và không sửa/xóa 19 Flyway migration lịch sử.

**Implementation:** Xóa React workspace/adapter/test import V1, toàn bộ Rust command/module `v1_import`, standalone Java exporter và dependency Rust chỉ phục vụ import. Settings chỉ còn sync. Version được đồng bộ thành 2.1.0 trong npm, Cargo, lockfile và Tauri config. Backup `lib.rs` trước refactor được tạo tại `docs/backups/remove-v1-import-2026-11-22/`.

**Lỗi và xử lý:** Bootstrap ban đầu bị PowerShell ExecutionPolicy, chạy lại bằng `-ExecutionPolicy Bypass`. Cargo trong sandbox không tải được registry/component, chạy lại ngoài sandbox đúng quyền. E2E nutrition gặp strict selector do có hai heading `Bữa 1`; đổi assertion sang phần tử đầu tiên và lượt chạy lại 4/4 PASS. Không che giấu các lượt lỗi.

**Verification:** Rust test 67 PASS, 2 ignored chỉ dành cho interactive Windows Credential Manager; fmt và clippy `-D warnings` PASS. Jest 34 suites/149 tests, ESLint, TypeScript/Vite production build và Chromium E2E 4/4 PASS. Native line coverage sau khi xóa importer là 78,58%; module mới của Feature 032 không có code mới, phần thấp chủ yếu ở OS credential/entrypoint/integration boundary. Reference scan không còn runtime/UI V1; `backend/v1-exporter` không tồn tại; migration registry vẫn PASS.

**Release:** `cargo tauri build` PASS, tạo NSIS `WorkoutSmartApp_2.1.0_x64-setup.exe`, 3.976.727 bytes. SHA-256 `9F94743EDED6B8454842CAA9E19CAE06A0E9BD668F34E8A8BE7662A68E31F726`; Authenticode `NotSigned`. Bộ cài nhỏ hơn bản 2.0.0 khoảng 139 KB và không chứa Java/Spring Boot/.NET runtime.

**Bước tiếp:** Chỉ giữ installer 2.1.0 + checksum trong `artifacts/`; xóa artifact 2.0.0, toolchain, dependency và build cache sau khi kiểm hash lần cuối.

## 45. Feature 033 Gate A/B/C — LLM Providers và right chat panel kiểu Zed — 2026-11-22

**Yêu cầu User:** Trải nghiệm LLM provider phải tương đương Zed, có khu vực provider trong Settings và chat panel bên phải.

**Audit/quyết định:** Singleton OpenAI hiện tại không đáp ứng. Giữ proposal/policy/preview/confirm, thay transport/settings bằng provider registry typed; hỗ trợ OpenAI, Anthropic, Gemini, OpenRouter, Ollama và OpenAI-compatible. Chat chuyển thành shell-level right panel; browser không nhận secret.

**Spec trước code:** Tạo `specs/033-zed-style-llm/` gồm spec EARS, plan Gate A→E, tasks, data model migration 013, IPC provider v2, threat model SSRF/secret/tool và Gate C review. General Spec tăng target lên 2.2.0, thêm UC-36 và FR-V2-020..026.

**Gate C:** APPROVED; ambiguity blocking = 0. Chưa sửa runtime code trong gate này. Bước tiếp theo là backup mọi file >200 dòng bị refactor, sau đó thực hiện D1 persistence/IPC theo thứ tự tasks.

## 46. Feature 033 implementation và release 2.2.0 — 2026-11-22

**Implementation:** Thêm migration 013/provider registry, credential theo provider UUID, adapter OpenAI/Anthropic/Gemini/OpenRouter/Ollama/OpenAI-compatible, model discovery/test connection, Settings LLM Providers và chat panel bên phải/overlay. Proposal vẫn qua schema/policy/preview/confirm. Endpoint custom chặn secret header, redirect, private/link-local/loopback sai loại và kiểm DNS trước request.

**Lỗi/root cause:** Cargo sandbox không tải registry nên chạy lại đúng quyền. Test migration cũ kỳ vọng 12 version, cập nhật regression lên 13. Coverage test phát hiện IPv6 `[::1]` chưa được nhận dạng IP; sửa normalize bracket ở cả save-time và request-time rồi thêm regression test.

**Evidence:** Frontend 36 suites/153 tests PASS; ESLint/build PASS; Chromium 5/5 PASS. Rust 82 PASS, 2 ignored interactive keyring smoke; fmt/clippy PASS. Coverage dòng module mới: `providers_v2.rs` 81,53%, `registry.rs` 80,55%. `cargo tauri build` PASS.

**Release:** NSIS `WorkoutSmartApp_2.2.0_x64-setup.exe`, 4.069.721 bytes; SHA-256 `B0B8C75FF72EE814A4A62B8FB065EB56165A749DE703BEEBC3E2CE3A3A35E53D`; Authenticode `NotSigned`.

## 47. Rà task còn lại và đồng bộ trạng thái canonical — 2026-11-22

**Quyết định:** Đối chiếu toàn bộ checkbox task V2 với checkpoint mới nhất thay vì dùng phần trạng thái lịch sử ở đầu nhật ký. Feature 033 có 24/24 task PASS và không còn task local mở. Hai acceptance T029-18/19 không còn là blocker vì toàn bộ Feature 029 đã bị Feature 032 retire; giữ bảng 029 làm evidence lịch sử và đổi trạng thái thành `NOT_APPLICABLE_RETIRED_FEATURE_032`.

**File:** Cập nhật header/trạng thái hiện tại của `nhatky.md`; sửa canonical decision import V1 trong `AGENTS.md` và `.specify/memory/constitution.md`; thêm lifecycle retired vào `specs/029-v1-import/tasks.md`.

**Evidence:** Quét toàn bộ `specs/**/tasks.md` không còn checkbox mở có thể xử lý local; chỉ còn T026-13 và T028-17 mang trạng thái external blocker. SHA-256 installer 2.2.0 được tính lại và khớp `B0B8C75FF72EE814A4A62B8FB065EB56165A749DE703BEEBC3E2CE3A3A35E53D`; `artifacts/` chỉ chứa installer 2.2.0 và sidecar checksum. `git diff --check` PASS; chỉ có warning line-ending trên file đã có sẵn, không có whitespace error.

**Blocker external còn lại:** T026-13 live provider cần API key/network do User chủ động cung cấp; T028-17 cần hai thiết bị OneDrive thật. Code signing/timestamp và fresh-machine install/uninstall cần certificate cùng Windows Sandbox/VM phù hợp. Không có task code local hợp lệ để tự tiếp tục mà không mở feature/spec mới hoặc có thêm môi trường từ User.

**Bước tiếp theo:** Chờ User chọn acceptance external cần chạy hoặc yêu cầu feature mới. Không tự commit/push/deploy.

## 48. Feature 034 Gate D/E và nâng coverage conversation — 2026-11-22

**Quyết định:** Gate coverage của Feature 034 áp dụng module mới, không áp dụng tổng crate. Giữ test theo hành vi validation/transaction/cascade; không dùng exclude/ignore coverage. Tổng crate được báo riêng để không đánh tráo phạm vi.

**File:** `web/src-tauri/src/assistant/conversations.rs`; đồng bộ evidence tại `specs/034-ai-conversation-threads/tasks.md` và checkpoint này.

**Test bổ sung:** Validation từ chối ID/title/content sai và thread không tồn tại; trigger fault tại insert assistant chứng minh user message, title và model metadata rollback cùng transaction; delete lặp lại vẫn thành công và foreign-key cascade xóa message.

**Lệnh/kết quả:** Baseline `cargo llvm-cov --all-targets --summary-only` xác nhận `conversations.rs` 77,88% lines và toàn crate 75,03%. Targeted conversation 5/5 PASS. Sau test mới, coverage chạy 90 test: 88 PASS, 2 ignored keyring smoke theo thiết kế; `conversations.rs` đạt **87,50% lines**, toàn crate 75,69%. `cargo fmt --check` PASS sau khi sửa một diff format; `cargo clippy --all-targets -- -D warnings` PASS. Frontend Jest 36 suites/154 tests PASS; ESLint PASS; TypeScript/Vite production build PASS; Chromium 5/5 PASS. Warning `NO_COLOR`/`FORCE_COLOR` của Playwright không phải test failure.

**Trạng thái:** T034-03..08 chuyển PASS. Gate module mới ≥80% đã đạt bằng test có giá trị; không tuyên bố tổng crate đạt 80%. T034-09 vẫn mở vì version/package hiện còn 2.2.0.

**Bước tiếp theo:** Đồng bộ version 2.3.0, build NSIS, kiểm version/hash/AuthentiCode, viết release note và chỉ sau evidence đó mới đóng T034-09.

## 49. Feature 034 package và phát hành local 2.3.0 — 2026-11-22

**Quyết định:** Chỉ package sau khi Gate E và coverage module mới đã PASS. Đồng bộ version ở npm, Cargo, lockfile và Tauri config; giữ artifact 2.2.0, không tự xóa bản cũ.

**File:** `web/package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `Cargo.lock`, `tauri.conf.json`; release note/checksum tại `docs/releases/`; installer và sidecar tại `artifacts/`; task Feature 034.

**Lệnh/kết quả:** `cargo tauri build` PASS, bao gồm TypeScript/Vite production build 57 modules và Rust release. NSIS tạo `WorkoutSmartApp_2.3.0_x64-setup.exe`, 4.091.259 bytes. PE ProductVersion/FileVersion đều là 2.3.0. SHA-256 `D84AE2E3499493AD66B5772E1B24BF54C3B54F2D9775843F3EF2DB4557E900EB`; Authenticode `NotSigned`.

**Trạng thái:** T034-09 chuyển PASS; Feature 034 hoàn tất toàn bộ task local. Chưa tuyên bố code-signing hoặc fresh-machine install/uninstall vì thiếu certificate và Windows Sandbox/VM phù hợp. Live provider và two-device OneDrive vẫn là acceptance external cũ.

**Bước tiếp theo:** Chờ User chọn acceptance external hoặc feature mới. Không tự commit/push/deploy; không dùng secret hay certificate giả để né blocker.

## 50. Feature 035 Gate A/B/C — commercial distribution — 2026-11-22

**Yêu cầu User:** Tiếp tục đến khi có bộ phần mềm thương mại để mang bán.

**Audit/quyết định:** Installer 2.3.0 đã có hash/release note nhưng thiếu EULA trong NSIS, publisher/copyright/category/description, privacy/safety/support disclosure, dependency inventory và customer ZIP exact-allowlist. Không thêm account/DRM/payment/telemetry. Publisher dùng owner canonical `Trần Quang Đạt`; license baseline dành cho một người mua trên thiết bị họ sở hữu/kiểm soát. EULA vẫn cần owner/cố vấn pháp lý duyệt theo thị trường cụ thể.

**Spec trước code:** Tạo `specs/035-commercial-distribution/` gồm EARS tiếng Việt, plan, package contract, threat model và tasks. General Spec tăng lên 2.4.0, thêm UC-38 và FR-V2-032..037; lifecycle thêm Feature 035.

**Gate C:** APPROVED cho implementation local; không đổi schema/IPC/domain. Exact ZIP allowlist và checksum contract đã chốt. Authenticode + clean install/uninstall giữ `BLOCKED_EXTERNAL`, không dùng cert giả hoặc máy hiện tại thay clean VM.

**Lỗi/nguồn:** Hai lượt truy cập tài liệu Tauri chính thức qua web lỗi decode response. Đã đối chiếu trực tiếp source schema Tauri 2.10.4/bundler 2.10.6 khóa trong toolchain: `bundle.publisher`, `copyright`, `licenseFile`, `category`, descriptions; NSIS đọc license file; Windows hỗ trợ `allowDowngrades` và NSIS config.

**Bước tiếp theo:** D1 soạn tài liệu giao khách; D2 cấu hình metadata/EULA/downgrade; D3 generator/verifier; sau đó full Gate E và build 2.4.0.

## 51. Feature 035 D1–D3 và dependency security hardening — 2026-11-22

**Tài liệu/metadata:** Thêm EULA, privacy notice, safety disclaimer, install/backup/support guide; Tauri có publisher/copyright/category/descriptions, NSIS Vietnamese/English, installer/uninstaller icon, EULA và `allowDowngrades=false`. Version npm/Cargo/Tauri đồng bộ 2.4.0.

**Package tooling:** Thêm generator dependency inventory/third-party notices từ package-lock + Cargo metadata Windows x64. Unknown license metadata làm pipeline fail; đã bổ sung parser cho legacy npm `licenses[]` sau khi `exit@0.1.2` bị phát hiện đúng. Verifier exact-allowlist có test bundle hợp lệ, file `.env` thừa và post-manifest tamper; 3/3 PASS. PowerShell packager kiểm version/PE/metadata, tạo manifest, ZIP canonical và verify trước/sau giải nén. Script được đổi sang ASCII để chạy trực tiếp trên Windows PowerShell 5 với `-ExecutionPolicy Bypass`.

**Security audit và root cause:** `npm audit --omit=dev` ban đầu phát hiện Axios/follow-redirects/React Router; full audit còn Vite/Jest/TypeScript ESLint toolchain. Nâng Axios 1.21.1, React Router 7.18.6, Vite 8.3.8, plugin React 6.3.0, Jest/jsdom 29.7, TypeScript ESLint 8.73 và dependency tương thích; audit production và full đều **0 vulnerability**. Jest 29 thiếu `jest-util` hoisted và jsdom 29 thiếu `crypto.randomUUID`; thêm đúng `jest-util@29.7.0` và deterministic UUID polyfill chỉ trong test setup. Lượt cuối Jest 36 suites/154 tests PASS, Chromium 5/5, lint/build PASS. Test vẫn in warning cũ React `act()` và media jsdom không implement; không che giấu nhưng không có test failure/production warning.

**RustSec:** Lượt đầu phát hiện `libsqlite3-sys 0.30.1` RUSTSEC-2026-0459. Nâng `rusqlite` 0.32→0.43 và `libsqlite3-sys` 0.40.0 patched; sửa query LIMIT sang `i64` do API mới strict hơn. Rust fmt, 88 PASS + 2 ignored interactive keyring smoke, clippy `-D warnings` PASS. Cargo audit cuối **0 vulnerability**; ba warning chrono/proc-macro-error/glib không nằm trong Windows x64 dependency tree và không có fixed upgrade cho hai warning đầu.

**Lỗi vận hành:** Web docs Tauri lỗi decode hai lần nên dùng source schema khóa trong toolchain. Inventory CLI lượt đầu thiếu version; metadata mặc định đòi Android crate nên khóa `--filter-platform x86_64-pc-windows-msvc`. npm audit fix có một lượt EBUSY cache và được retry bằng cache cô lập; cache đã xóa. Các lỗi đều được sửa root cause, không dùng ignore/exclude.

## 52. Feature 035 Gate E và commercial package 2.4.0 — 2026-11-22

**Build:** `cargo tauri build` PASS với Vite 8 production 41 modules và Rust release. NSIS `WorkoutSmartApp_2.4.0_x64-setup.exe` 4.128.792 bytes; ProductVersion/FileVersion 2.4.0; SHA-256 `8CB15A77F0C3FF52AB8B17647732C2959FB93A0E52C3C970423DE48389511A47`; Authenticode `NotSigned`. Generated NSIS script có `MUI_PAGE_LICENSE` và downgrade-block branches.

**Commercial bundle:** `WorkoutSmartApp-2.4.0-commercial.zip` 4.279.163 bytes; SHA-256 `C652C47C2E60333388045FB83BF74CCDED9BD99791633B5E5815CCC4171A2181`. Exact 9 entries: installer, SHA manifest, release note, EULA, privacy, safety, install/backup/support, third-party notices và dependency inventory 1.005 records. Verifier PASS ở staging và sau giải nén; sidecar hash được tính độc lập và khớp. `git diff --check` PASS, chỉ có line-ending warning file cũ.

**Trạng thái:** T035-03..08 PASS; toàn bộ work local đã đóng. T035-09 giữ `BLOCKED_EXTERNAL`: cần certificate thật/timestamp, Windows 10/11 clean VM install/update/downgrade/uninstall và owner/legal review tên pháp lý, support, refund/consumer terms. Thêm `docs/commercial/SELLER-CHECKLIST.md`; không tuyên bố artifact unsigned là SmartScreen-trusted.

**Bước tiếp theo:** Owner dùng customer ZIP hiện tại cho review/demo. Trước bán rộng rãi, hoàn thành seller checklist; sau khi ký installer phải chạy lại packager vì chữ ký làm đổi hash. Không tự commit/push/deploy.

## 53. UTF-8 audit, native coverage và release startup smoke — 2026-11-22

**Yêu cầu User:** Kiểm UI có lỗi UTF-8 hay không, chạy một lượt coverage và mở app chạy thử.

**UTF-8 evidence:** Quét strict UTF-8 toàn bộ `web/src`, `web/src-tauri/src`, `web/src-tauri/legal` và `docs/commercial` PASS; HTML khai báo `<meta charset="UTF-8">`. Quét thêm không có replacement character U+FFFD hoặc C1 control U+0080..U+009F. Lượt regex rộng ban đầu báo `Âm lượng`, `DINH DƯỠNG`, `TIẾN BỘ` và EULA là candidate vì ký tự tiếng Việt hợp lệ; kiểm codepoint xác nhận không phải mojibake, không sửa sai text hợp lệ.

**Coverage đúng một lượt:** `cargo llvm-cov --all-targets --summary-only` chạy 90 test: 88 PASS, 2 ignored interactive Windows Credential Manager, 0 failure. Tổng native 75,69% lines. Module feature vẫn đạt Gate riêng: `providers_v2.rs` 83,47%, `registry.rs` 80,55%, `conversations.rs` 87,50%; `proposals.rs` 91,76%, `sse.rs` 100%.

**Startup smoke:** Computer Use native pipe lỗi `file not found` sau retry/reset nên không thể chụp và điều hướng UI tự động. Fallback launch trực tiếp release binary `target/release/workoutsmart-desktop.exe` theo yêu cầu User; PID 14232 ban đầu `Responding=True`, title `WorkoutSmartApp`. Process vẫn sống sau smoke nhưng Windows sau đó không trả main-window handle/title; không dùng trạng thái process để giả nhận visual acceptance. Không cài installer, không nhập credential và không mutation dữ liệu qua UI.

**Bước tiếp theo:** User có thể quan sát cửa sổ app đang mở/chạy thử. Muốn có visual acceptance tự động cần Computer Use helper hoạt động hoặc clean Windows VM; không cần sửa UTF-8 theo evidence hiện tại.
## 54. Feature 036 Gate A–C — audit và khóa thiết kế UI/UX — 2026-11-22

**Yêu cầu:** Redesign giao diện desktop đang khó dùng; giữ nguyên nghiệp vụ và chuẩn bị tiếp tục commercial packaging sau verification.

**Gate A:** Đã đọc `specs/General Spec.md`, nhật ký, Git status, ADR 0001, lifecycle, `App.tsx`, `WorkoutWorkspace.tsx` và stylesheet. Root cause: shell thật dùng sidebar phẳng chín mục; CSS có legacy workspace styles chồng với app-shell design system chưa được sử dụng; responsive cũ biến navigation thành lưới nút thiếu drawer/ngữ cảnh.

**Gate B:** General Spec nâng baseline 2.5.0, thêm UC-39 và FR-V2-038..043; lifecycle thêm Feature 036 active. Không cần ADR mới vì không đổi React/IPC/Rust/SQLite boundary.

**Gate C:** `specs/036-premium-desktop-ui/` khóa EARS tiếng Việt, information architecture theo nhóm, token system, breakpoint, accessibility và test matrix. Ambiguity blocking = 0.

**File:** `specs/036-premium-desktop-ui/{spec,plan,tasks}.md`, `specs/General Spec.md`, `specs/V2-feature-lifecycle.md`, `nhatky.md`.

**Lệnh/kết quả:** Read-only audit và Git status hoàn tất. Lượt Playwright baseline tự tạo profile không sinh screenshot trong timeout nên không được tính visual evidence; tiến trình Vite vẫn dùng cho lượt kiểm chứng sau implementation.

**Bước tiếp:** Backup stylesheet >200 dòng, triển khai shell + visual system, thêm regression test rồi chạy Gate E đầy đủ.

## 55. Feature 036 Gate D–E và commercial package 2.5.0 — 2026-11-22

**Implementation:** Thêm `WorkspaceChrome.tsx` tách shell khỏi domain: navigation theo nhóm Tổng quan/Luyện tập/Sức khỏe/Hệ thống, SVG icon local, active state semantic, page context, local-data indicator, profile card, assistant launcher, drawer mobile có backdrop/Escape và nút AI trên mobile topbar. Theme chuyển sang graphite + lime, system font offline, card hierarchy, target tối thiểu 44 px, focus visible và reduced-motion. Nghiệp vụ lịch/dinh dưỡng/pantry/statistics, AI preview/confirm và persistence không đổi.

**Backup/file:** Backup `web/src/index.css` trước refactor tại `docs/backups/ui-redesign-2026-11-22/index.css.before-feature-036`; hash khớp source ban đầu. File chính: `web/src/features/workspace/WorkspaceChrome.tsx`, test tương ứng, `WorkoutWorkspace.tsx`, `index.css`, `web/e2e/ui-redesign.spec.ts`, Feature 036 spec/review và version metadata 2.5.0.

**Regression đã sửa:** Targeted unit lượt đầu fail do role đặt trên `aside` thay vì `nav`; sửa landmark/name. Build lượt đầu bắt `WorkspaceView` có nhánh workout không hợp lệ với chrome; tách typed `ChromeView`. Axe bắt label-content-name-mismatch và page context ngoài landmark; bỏ aria-label override, dùng natural accessible name và region có label. Full E2E lượt đầu 5/6 vì ở 700 px AI action nằm trong drawer ngoài viewport; thêm mobile AI action. Không disable axe/rule và không bỏ test.

**Evidence:** Jest coverage đúng một lượt 37 suites/158 tests PASS; tổng frontend **82,14% lines**, module mới `WorkspaceChrome.tsx` **95% lines**. Lint PASS; TypeScript/Vite production build PASS (42 modules). Chromium cuối **6/6 PASS** gồm axe, no-overflow desktop/mobile, drawer bounds/Escape và assistant overlay. UTF-8 strict 135 file PASS: decode/replacement/C1 đều 0. Visual inspect ba ảnh desktop/mobile/menu PASS. Warning legacy React `act()` và jsdom media vẫn xuất hiện trong coverage nhưng không có test failure và không bị che giấu.

**Commercial 2.5.0:** `cargo tauri build` PASS; NSIS 4.130.708 bytes, ProductVersion/FileVersion 2.5.0, SHA-256 `0FBE684FD2CD0181E96874A20995126DD94F916808965CE8392AA902FAFAA104`, Authenticode `NotSigned`. Commercial tests 3/3 PASS; exact allowlist 9 file + inventory 1.005 dependency verified trước/sau unzip. ZIP 4.281.138 bytes, SHA-256 `67A31398AF70AF91CFCD190179091C603037A0C87EBCC7D06331C742F435704D`.

**Trạng thái:** T036-01..09 PASS; Feature 036 đóng local. Bản đem bán kỹ thuật nằm tại `artifacts/WorkoutSmartApp-2.5.0-commercial.zip`. Trước bán rộng rãi vẫn phải ký code/timestamp, chạy clean Windows VM và owner/legal hoàn tất seller checklist; ký lại sẽ làm đổi hash nên phải package lại.

## 56. Patch 2.5.1 — đổi Pantry thành Kho thực phẩm — 2026-11-22

**Phản hồi User/spec:** “Pantry” khó hiểu. Bổ sung FR-UI-011 và FR-V2-044: UI phải dùng “Kho thực phẩm”/“kế hoạch bữa ăn”; tên kỹ thuật chỉ tồn tại trong code và persistence contract.

**Implementation:** Đổi nhãn navigation, page context, tiêu đề, hướng dẫn, CTA và validation sang tiếng Việt rõ nghĩa. `pantry` trong type, document key, localStorage và SQLite/sync contract được giữ nguyên nên không migration và không mất dữ liệu. Version nâng patch 2.5.0→2.5.1 để không ghi đè artifact đã có hash.

**Regression:** Lượt targeted đầu bắt hai assertion cũ còn “meal plan”; đã cập nhật đúng expected text. Full Jest 37 suites/158 tests PASS; lint/build PASS; Chromium lượt đầu 5/6 do một E2E locator cũ timeout, sửa locator rồi lượt cuối 6/6 PASS. Warning legacy `act()`/jsdom media vẫn không đổi và không phải failure.

**Commercial:** Tauri/NSIS 2.5.1 PASS. Installer 4.129.068 bytes, SHA-256 `76AAC79A5F6D6D1336D73093F8786244E97FC9E95083FFBEA4078BA89AFDFA32`; ZIP 4.279.581 bytes, SHA-256 `8FC466862AB4E835D3784C8BB974B565544218E61854E0A6B3189D3F04BBB4CC`. Exact allowlist 9 file/1.005 dependency verified trước và sau unzip. Authenticode vẫn `NotSigned`.

## 57. Patch 2.5.2 — làm lại trang Tiến trình và loại console window — 2026-11-22

**Phản hồi User/evidence:** Ảnh runtime cho thấy UI chưa đạt: trang Tiến trình lặp “Tiến trình/Thống kê”, 13 card đồng trọng lượng, quá nhiều khoảng trống và copy kỹ thuật. User cũng báo app bật kèm CMD.

**Design pass theo skill frontend-design:** Chốt hướng “bảng điều khiển huấn luyện viên cá nhân”: một spotlight insight là điểm nhớ chính; panel phụ “Điểm đáng chú ý”; metric grid chỉ còn lớp dữ liệu hỗ trợ; sentence case và copy hướng dẫn bằng ngôn ngữ người dùng. Không thêm ảnh/font CDN/network.

**Implementation:** `StatisticsWorkspace.tsx` thêm spotlight, focus message, next insight và nhãn tiếng Việt; `index.css` thêm layout responsive riêng cho stats, giảm card uniformity và xử lý mobile. `src-tauri/src/main.rs` thêm `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]` để release không mở console window. Version nâng 2.5.1→2.5.2.

**Verification:** Targeted 6/6 PASS; full Jest 37 suites/158 tests PASS; lint/build PASS; Chromium E2E 6/6 PASS; commercial tests 3/3 PASS; Tauri NSIS 2.5.2 PASS, ProductVersion/FileVersion 2.5.2. Installer 4.135.409 bytes SHA-256 `300A29E6513190D4AF228959FABF12209135FF02766D616FC97F9C5FD54896B8`; ZIP 4.285.923 bytes SHA-256 `82ED8BA27AC8BCEED0BF3D68067008EABDF43744F2DF407F3446D46467A44BD5`. Authenticode vẫn `NotSigned`.

**Giới hạn:** Playwright one-off screenshot seed lần này timeout nên không tính làm visual evidence; E2E harness chuẩn và screenshot visual trước đó vẫn PASS. Cần mở installer 2.5.2 trên máy sạch để xác nhận thực tế không còn CMD; không chạy installer tự động trong lượt này.

## 58. Patch 2.5.3 — responsive contract cho toàn bộ workspace — 2026-11-22

**Phản hồi User:** Lỗi fit không chỉ ở một màn; quy tắc thao tác phải tối đa 3 tương tác cho việc đơn giản và tối đa 6 cho việc phức tạp. Màn đồng bộ có quá nhiều khối kỹ thuật và form bị dàn ngang.

**Implementation:** Bổ sung responsive contract dùng chung trong `web/src/index.css`: mọi workspace giữ `min-width: 0`, không horizontal overflow, form/action tự xếp dọc khi thiếu chiều rộng, bảng/JSON cuộn nội bộ, grid lịch/bài tập/dinh dưỡng/kho/lịch sử co theo 900/520 px; status sync chuyển thành metric grid. Tauri window cho phép resize tới 360×560. Thêm E2E duyệt toàn bộ navigation ở viewport 1000 px và giữ kiểm tra mobile 390 px.

**Verification:** Jest 37 suites/158 tests PASS; lint PASS; Chromium E2E 7/7 PASS, trong đó test cuối duyệt toàn bộ 7 workspace ở viewport tối thiểu 360×560 và xác nhận không horizontal overflow; các warning legacy `act()`/jsdom media vẫn được ghi nhận, không có test failure. Spec thêm FR-V2-045/FR-UI-012.

**Đóng gói:** Tauri/NSIS 2.5.3 PASS; installer 4.132.941 bytes, SHA-256 `6AD90004FA84AF7C4E51D73EB0413AF38F621E2B574A909B4F36E0FB8532F538`; ZIP 4.283.454 bytes, SHA-256 `A946592AD079A592138FD937E31CEA5646DD5F3E53FB8189AF5909317DCF21BE`. Commercial tests 3/3 PASS, exact allowlist 9 files + 1.005 dependencies; Authenticode `NotSigned`. Bản sạch đã chép tại `D:\WorkoutSmartApp-Clean-Install-2.5.3`.

## 59. Patch — chặn ghi hiệp vượt targetSets — 2026-11-22

**Bug:** Source training cũ tính hiệp tiếp theo bằng số log đã ghi nhưng thiếu guard ở `saveSet()`/duration; target 4 có thể tiếp tục gọi API tới hiệp 20.

**Fix:** Thêm guard theo `currentEx.targetSets` cho cả rep và duration ở `pages/training/WorkoutSession.tsx`; khóa nút hoàn thành sau hiệp cuối. Domain V2 đã có boundary validation; bổ sung regression test target 4 không ghi được hiệp 5.

**Verification:** Jest 37 suites/159 tests PASS; targeted workspace tests 11/11 PASS; lint/build PASS; Chromium E2E 7/7 PASS trước patch guard. Release Tauri rebuild PASS và đã mở kiểm tra với PID 22972.

## 60. Exercise library picker và AI plan preview — 2026-11-22

**Phản hồi User:** Bỏ dropdown dataset dài; khi thêm bài phải tìm trong Kho bài tập, có thể tạo bài mới trong popup; AI/RAG được đọc kho và lên plan nhưng không tự ghi dữ liệu chưa xác nhận.

**Design theo skill frontend-design:** Thay select bằng picker responsive có ô tìm kiếm, lọc kiểu đo, danh sách item dễ quét và CTA “Tạo bài tập mới”. Form tạo mới dùng cùng modal, lưu vào thư viện rồi thêm ngay vào ngày đang chọn; thao tác giữ trong 1–2 lượt tương tác. Dữ liệu seed/reference cũ không bị xóa để bảo toàn lịch và history.

**Implementation:** Thêm `web/src/features/exercise/ExercisePickerModal.tsx`, nối `WorkoutWorkspace.tsx` và responsive CSS. Assistant nhận context thư viện local, tạo bản nháp plan theo bài đang hoạt động, hiển thị preview và chỉ thêm vào ngày hiện tại sau nút xác nhận. AI không được bypass validation/domain boundary hay tự cung cấp canonical workout values.

**Verification:** Lint PASS; Jest coverage một lượt **38 suites/160 tests PASS**, tổng lines **81,84%**, module `ExercisePickerModal.tsx` **86,20% lines**, domain `schedule.ts` **99,42% lines**. E2E lượt đầu 6/7 do locator RPE cũ trùng control thay bài; đã sửa locator theo spinbutton và lượt cuối **7/7 PASS**, gồm accessibility, persistence và responsive 360–1000 px. Production build PASS. Warning legacy `act()`/jsdom media tiếp tục được ghi nhận, không dùng để che failure.

**Bước tiếp:** nếu phát hành commercial build, dừng release process đang chạy rồi rebuild Tauri và cập nhật installer/hash; không dùng artifact 2.5.3 cũ cho feature này.

## 61. Loại bỏ hoàn toàn dataset bài tập mặc định — 2026-11-22

**Phản hồi User:** Không dùng dataset bài tập cũ nữa.

**Implementation:** Xóa toàn bộ `SEED_EXERCISES` khỏi `web/src/domain/schedule.ts`; `initialSchedule()` tạo `library: []`; `scheduleStore` không còn fallback/merge dataset mặc định. Kho bài tập mới chỉ nhận bài do người dùng tạo hoặc plan local-AI được xác nhận. Các bài đã lưu trong localStorage vẫn được giữ nguyên để không làm mất lịch sử cá nhân; không có bài cũ nào được tự bơm vào cài đặt mới.

**Verification:** Jest 38 suites/160 tests PASS; lint/build PASS; E2E 7/7 PASS sau khi sửa flow clean-install để tạo bài trong Kho bài tập trước khi lập lịch. Test fixture được chuyển vào test, không quay lại production dataset.

## 62. Feature 037 Gate A–C — LLM Providers parity với Zed — 2026-11-22

**Yêu cầu User:** Code lại LLM Provider có thiết kế và cách hoạt động giống Zed IDE.

**Gate A:** Đã đọc General Spec, nhật ký, Git status, constitution, Feature 033 và code React/Rust liên quan. Worktree có nhiều thay đổi ngoài task nên chỉ chạm spec/UI provider/test/CSS. Root cause UI: card grid dày, action dồn hàng và form inline không khớp Settings Editor hiện tại của Zed.

**Nguồn đối chiếu:** Tài liệu chính thức Zed xác nhận Settings → AI → LLM Providers, keychain, compatible endpoints và model selector. Source công khai `crates/settings_ui/src/pages/llm_providers_page.rs` xác nhận provider section icon + divider, API key state/reset, Configure sub-page và Add Provider popover `Compatible APIs`.

**Gate B/C:** General Spec 2.5.4 thêm UC-40/FR-V2-046..051; lifecycle thêm Feature 037. `specs/037-zed-provider-parity/` khóa EARS, token/layout, state và test matrix. Giữ registry/keyring/SSRF/proposal boundary Feature 033; không migration và không sao chép asset Zed. Blocker = 0.

**Bước tiếp:** Backup stylesheet >200 dòng, triển khai D và chạy Gate E.

## 63. Feature 037 Gate D–E — LLM Providers parity với Zed — 2026-11-22

**Implementation:** Viết lại `LlmProviderSettings.tsx` theo state list/sub-page. Provider dùng section phẳng có glyph nội bộ + divider; key chưa có dùng input write-only hỗ trợ Enter/Lưu, key đã có dùng trạng thái + Đặt lại; Add Provider là popover có nhóm Providers/Compatible APIs; Configure mở sub-page Back/Save chứa endpoint, model, discovery, enable/default, connection test và delete. Delete chỉ đóng sub-page sau IPC thành công. CSS responsive chuyển hai cột thành một cột dưới 760 px.

**Backup/file:** Trước khi sửa stylesheet >200 dòng đã backup `web/src/index.css` tại `docs/backups/llm-provider-parity-2026-11-22/index.css.before-feature-037`; SHA-256 source/backup cùng `02F2846ABFC4EB2C09F35213B1441635D5E211E2AEBEB21A5B52F8A2243FD0BA`. File chính: component/test, `index.css`, Feature 037 spec/plan/tasks/review, General Spec và lifecycle.

**Regression:** Targeted lượt đầu 4/5 do assertion đòi heading giữ tên sau khi test tự thay tên bằng khoảng trắng; UI vẫn giữ đúng sub-page/form/error. Sửa assertion theo invariant context rồi 5/5 PASS. Coverage targeted: 90,19% lines (76,86% statements, 77,04% branches, 64,70% functions).

**Gate E:** Full Jest 38 suites/163 tests PASS; lint PASS; TypeScript/Vite production build PASS (44 modules); Chromium E2E 7/7 PASS. Warning legacy React `act()` ở CommunityFeed/Music và jsdom không implement media play/pause vẫn xuất hiện, không bị che giấu và không liên quan provider slice. Không chạy Rust/Tauri vì không đổi Rust, migration, IPC contract hoặc packaging.

**Trạng thái:** T037-01..05 PASS; Feature 037 hoàn tất local. Không commit/push/deploy và không đọc secret.

## 64. Feature 025 replanning — Kho thực phẩm và Daily Meal Planning — 2026-11-23

**Yêu cầu User:** Lập plan và task triển khai lại ba chức năng phối hợp: kho thông tin dinh dưỡng, kho thực phẩm và thực đơn/ghi nhận đã ăn; ngày là đơn vị plan canonical, tuần/tháng là chế độ xem.

**Quyết định:** Feature 025 lên version 2.0.0, trạng thái `DRAFT FOR GATE A/B`. Daily View là trung tâm; ConsumptionEvent và PantryMovement append-only; actual source Pantry mới trừ kho; Completed/Skipped do User xác nhận; Target/Planned/Eaten/Remaining/Over/Forecast tách riêng; Rust fixed-point canonical; không hard-code tỷ lệ macro y tế; AI để Phase 3 và bắt buộc preview/confirm.

**File:** `specs/025-pantry-meal-planning/spec.md`, `plan.md`, `tasks.md`. Trước khi cập nhật nhật ký >200 dòng đã tạo `docs/backups/nhatky-before-feature-025-replan-2026-11-23.md`; SHA-256 source và backup trước sửa cùng `656D598A86EAA83D2BDB537119C8081446B7E7BCBD7454FC6D2A2E4AC6975D31`.

**Gate/evidence:** Hoàn thành tài liệu planning, chưa tuyên bố Gate A PASS. Blocker Gate A gồm authoritative write paths, document/projection/outbox transaction boundary, sync replay/dedupe, highest migration và legacy mapping. Task mới đều `PLANNED` hoặc `PENDING`, không dùng checkbox thay evidence.

**Verification:** Chỉ kiểm tra tài liệu/diff; không chạy test/build vì chưa thay implementation. Không commit/push/deploy và không đọc secret.

**Bước tiếp:** Thực hiện T025-A01→A04, cập nhật evidence Gate A; sau đó review/khóa Gate B/C trước khi viết code D0.

## 65. Feature 025 Gate A — Discovery audit — 2026-11-23

**Kết quả:** T025-A01→A04 PASS trong phạm vi audit. Xác định write path hiện tại là React/TypeScript domain → batch JSON documents → Rust `save_many`; `app_document`, relational projection và sync outbox commit trong cùng transaction. Sync apply có applied-change dedupe, HLC/LWW, tombstone và checkpoint transaction. Highest migration là 014.

**Finding:** JSON document vẫn authoritative; `consumedKeys` chưa phải durable receipt/hash; macro hiện hard-code 1,6g/kg protein và 25% fat bằng TypeScript floating point, chưa có MacroTargetRevision. Feature 025 phải bảo toàn V2 data/migration 010 và không hồi sinh V1 importer.

**Verification:** Targeted Jest 4 suites/19 tests PASS. `cargo test` BLOCKED vì environment không có lệnh Cargo; không tuyên bố Rust runtime PASS. Báo cáo: `specs/025-pantry-meal-planning/gate-a-audit.md`.

**Backup:** Trước khi sửa journal đã tạo `docs/backups/nhatky-before-feature-025-gate-a-2026-11-23.md`; SHA-256 source/backup cùng `8A4DB18662804B5D7C2ECECC60D0BBDD543A9303C1BEBD51CB89958BA90E0301`.

**Bước tiếp:** Gate B khóa EARS/phase/acceptance/traceability; Gate C khóa schema, IPC, migration/cutover và write-set trước D0. Không commit/push/deploy, không đọc secret.

## 66. Feature 025 Gate B — Requirements — 2026-11-23

**Kết quả:** T025-B01/B02 PASS. Bổ sung FoodReference CRUD/version/normalization, durable receipt/hash, TargetRevision không hard-code, Forecast không đếm trùng, JSON→relational compatibility, ba nhãn UI và AI suggestion tùy chọn tại Daily View. Missing nutrition trả `needs_input` và chặn confirm.

**Trace:** UC-30/31; FR-V2-010/011/012/013/044/044A; FR-024-001/004/006/013 đều có mapping PASS. `git diff --check` exit 0; warning LF→CRLF General Spec được ghi nhận.

**Bước tiếp:** Gate C khóa C-01→C-08 trước D0. Không commit/push/deploy.

## 67. Feature 025 Gate C — Architecture — 2026-11-23

**Kết quả:** T025-C01→C03 PASS về thiết kế. Khóa migration 015–017, fixed-point mg/milli-kcal/basis-points, TargetRevision, forecast attribution, JCS+SHA-256 receipt, IPC/errors, atomic transaction, deterministic V2 backfill/single-write cutover và disjoint write-set.

**Giới hạn:** Chưa implementation PASS; Cargo vẫn thiếu. D0 bắt đầu bằng migration/persistence foundation và compatibility tests. Không commit/push/deploy.

## 68. Feature 025 D0 — Migration 015 foundation — 2026-11-23

**Implementation:** Coding agent tạo migration append-only 015 gồm 10 bảng foundation cho food/version/conversion, pantry, TargetRevision và daily planning; đăng ký registry và thêm constraint/fresh/rerun/014-upgrade tests. Coordinator cập nhật regression list migration trong `lib.rs` từ 1..14 thành 1..15.

**Backup:** `lib.rs` được backup trước sửa tại `docs/backups/feature025-d0-migration015-2026-11-23/lib.rs.before-migration015-regression-fix`, SHA-256 `C09CE63D4FF805EE8CFA507D167B2BA142F83DD593EB40FE742150F76C3F66BA`. Journal backup tại `docs/backups/nhatky-before-feature-025-d0-015-2026-11-23.md`, hash `3AA092FD72A3221107E17A39EB0FDBEDFB6AD8594E58003B4BB804AF66203365`.

**Verification:** rustfmt check PASS; migration tests 7/7 PASS; full Cargo 93 PASS, 0 fail, 2 ignored do Windows Credential Manager tương tác. `T025-D00` PASS. Không commit/push/deploy.

**Bước tiếp:** T025-D01 compatibility reader/backfill, sau đó T025-D02 relational persistence foundation tiếp theo.

## 69. Feature 025 D0 — Compatibility reader/backfill — 2026-11-23

**Implementation:** Thêm `feature025/compatibility.rs` đọc V2 `app_document`, tạo deterministic BackfillPlan cho migration 015, bảo toàn ID/expiry/location/provenance/conversion/plan và deferred confirmed snapshots; thiếu canonical nutrition báo `NeedsInput`. Rerun idempotent, caller sở hữu transaction, chưa bật cutover.

**Verification:** compatibility 10/10 PASS; full Cargo 103 PASS, 0 fail, 2 ignored; coverage 90,26% lines, 88,50% regions, 94,85% functions; rustfmt PASS. Warning dead_code do module chưa được production path gọi. Evidence được gộp vào `T025-D00`.

**Điều chỉnh thứ tự:** Tracker hiện tại định nghĩa `T025-D01` là Food Reference, không phải compatibility. Bước tiếp đúng là T025-D01 Food version/provenance/conversion/allergen; không ghi sai trạng thái task.

## 70. Feature 025 D1 — Food Reference checkpoint — 2026-11-23

**Tái hiện/root cause:** `web/src-tauri/src/feature025/food.rs` đã có domain implementation nhưng chưa được khai báo trong `feature025/mod.rs`; vì vậy targeted Cargo trước sửa chạy 0 test. Đã nối module vào crate và bổ sung TypeScript IPC-preflight regression tests tại `web/src/domain/feature025/food.test.ts`.

**Evidence:** Rust Food targeted 13/13 PASS; TypeScript Food 1 suite/5 tests PASS, line coverage 85,52%; full Rust 116 PASS, 0 fail, 2 ignored do Windows Credential Manager tương tác; `cargo fmt --check` PASS; web production build PASS. Lệnh Cargo dùng project-local toolchain dưới `.toolchains` vì `cargo` không có trong PATH.

**Warning/blocker:** `cargo clippy --lib --tests -- -D warnings` FAIL do `feature025/food` và compatibility foundation chưa được production path sử dụng; không che warning và chưa đánh dấu `T025-D01` PASS. Bước tiếp theo là nối Food repository/IPC authoritative, sau đó chạy lại clippy/coverage trước khi đóng D1.

**Backup:** Trước khi sửa journal >200 dòng đã tạo `docs/backups/feature025-d01-2026-11-23/nhatky.before-d01.md`; source và backup có cùng SHA-256 `EF8E676B3746F385A932E67B1B9BBF4DF9DFF5E7B0BE96528B710A63246D7A4`.

## 71. Feature 025 Gate D–E — Hoàn tất ba chức năng dinh dưỡng — 2026-11-23

**Kết quả:** T025-D01→D14 và E01→E03 PASS. Ba khu vực độc lập nhưng dùng chung canonical data đã hoàn tất: Kho thông tin dinh dưỡng, Kho thực phẩm và Thực đơn/ghi nhận đã ăn.

**Implementation:** Nối FoodReference domain vào repository/IPC/UI với immutable version, normalization, provenance, verified conversion, allergen/diet guard và archive. Pantry dùng fixed-point mg, revision, append-only movement, receipt/hash và outbox trong cùng transaction. MacroTarget effective-dated dùng TDEE + adjustment và basis points. DailyPlan có day/week/month, multi-day preview 1–14 ngày chỉ reservation/shortage trước confirm. ConsumptionEvent/EatenComponent append-only hỗ trợ matched/partial/replacement/additional/unplanned, nguồn Pantry/External/Other, correction/reversal bù kho, explicit Completed/Skipped và history qua reload.

**Persistence/sync/cutover:** Thêm migration append-only 016–017 cho receipt, pantry movement, consumption/eaten snapshots, projections, source map và cutover state; migration 015 không sửa. Startup chạy reconciliation có source hash/map, giữ JSON gốc và chỉ chuyển `relational` khi không có discrepancy. Outbox Feature 025 replay vào relational tables theo HLC/LWW, dependency, applied-change dedupe/checkpoint và rebuild DailySummary; retry không nhân đôi effect.

**File chính:** `feature025/{food_repository,pantry,macro_target,meal,planner,sync_replay,compatibility}.rs`, `sync/repository.rs`, migration 016–017, Tauri commands trong `lib.rs`; adapters `foodReferenceStore.ts`, `pantry025.ts`, `meal025.ts`; ba workspace nutrition025 và tests; navigation/workspace; E2E customer journey; Feature 025 task/spec/Gate E report.

**Verification:** Full Rust 139 PASS, 0 fail, 2 ignored do Windows Credential Manager tương tác; clippy `-D warnings` PASS; Tauri debug no-bundle build PASS. Feature 025 Rust line coverage: 90,02% compatibility, 100% food, 82,62% food repository, 88,96% macro, 80,99% meal, 82,12% pantry, 87,50% planner, 82,42% sync replay. Full Jest 42 suites/175 tests PASS; targeted Feature 025 91,25% lines, DailyMealWorkspace 92,78%; lint/build PASS. Playwright/axe 7/7 PASS, gồm record 150g → correction 100g → reload → pantry 900g. Commercial 3/3 PASS; 19/19 Flyway V1 SHA-256 nguyên vẹn.

**Warning:** Full Jest còn in warning legacy ngoài scope về React `act()` ở CommunityFeed/Music và jsdom media play/pause; không có failure. Hai test Credential Manager vẫn ignored có chủ đích. Blocker còn lại: 0.

**Backup:** Các file >200 dòng được backup theo từng slice trong `docs/backups/feature025-*`. Trước cập nhật checkpoint này, journal được backup tại `docs/backups/feature025-gate-e-2026-11-23/nhatky.before-gate-e.md`, SHA-256 `56DC3729697778BD688E4592A8232F67C082A29A48FAFD509CDEE0B95CBB901C`.

**Trạng thái/bước tiếp:** Feature 025 hoàn tất local theo Gate A→E. Không commit/push/deploy, không đọc secret và không phát hành artifact commercial mới.


## 72. 2026-11-23 — Feature 025 UX remediation 2.2.0, chờ User duyệt dev UI

**Quyết định:** mở lại Feature 025 theo evidence từ hai vai độc lập: một vai sử dụng như người dùng và một vai audit UI/UX. Giữ ngôn ngữ thiết kế `designs/DESIGN.md`: nền `#121212`, surface `#181818/#1f1f1f`, accent chức năng `#1ed760`, pill controls và nhịp 8px. Luồng canonical trên UI được đổi thành `Dữ liệu thực phẩm → Kho thực phẩm → Thực đơn`; Daily View ưu tiên ngày, tổng quan chính và các bữa, còn macro/planner/món ngoài kế hoạch nằm trong disclosure nâng cao.

**Domain:** planner không còn suy ra một khối lượng khổng lồ từ target kcal. Preview chỉ dùng conversion `serving` đã được User xác minh, tối đa một khẩu phần cho mỗi thực phẩm trong một ngày; thiếu serving trả `needs_input`, thiếu tồn hoặc năng lượng trả `shortage`. Confirm preview gửi toàn bộ components thay vì chỉ component đầu tiên. Browser fallback và Rust canonical được sửa cùng quy tắc.

**File:** `specs/025-pantry-meal-planning/{spec,plan,tasks}.md`; `web/src/features/workspace/{WorkspaceChrome,WorkoutWorkspace}.tsx`; `web/src/features/nutrition025/{DailyMealWorkspace,FoodReferenceWorkspace,PantryInventoryWorkspace}.tsx` và tests; `web/src/desktop/meal025.ts`; `web/src-tauri/src/feature025/planner.rs`; `web/src/index.css`; `web/e2e/customer-journeys.spec.ts`. Backup trước khi sửa file >200 dòng tại `docs/backups/feature025-ux-remediation-2026-11-23/`.

**Lệnh/kết quả:** `npm.cmd run lint` PASS; `npx.cmd tsc -b --noEmit` PASS; targeted Jest 4 suites/11 tests PASS; Playwright Chromium 7/7 PASS gồm persistence, axe, 360px/viewport overflow và toàn bộ workspace views. Vite dev server hot-reload không báo lỗi và tiếp tục chạy tại `http://127.0.0.1:5173`.

**Blocker/warning:** `cargo` không có trong PATH và không tìm thấy tại các vị trí toolchain thông dụng của phiên shell này, nên planner Rust test chưa chạy lại; T025-U05 giữ PENDING. Theo yêu cầu User, chưa chạy production/Vite/Tauri build trước khi duyệt giao diện.

**Bước tiếp:** User xem UI trên dev server; nếu duyệt thì khôi phục/định vị Rust toolchain, chạy planner/full Rust regressions và production build phù hợp.

## 73. 2026-11-23 — Đơn giản hóa UI Dinh dưỡng theo duyệt trực quan

**Phản hồi User/evidence:** ảnh thực tế ở viewport hẹp cho thấy thanh ba bước lặp lại điều hướng chính, nhiều lớp nút/khung và `fieldset` trình duyệt tạo viền trắng thô quanh form thêm thực phẩm.

**Quyết định/spec:** thêm `FR-025-UI-010`: không lặp thanh nút ba bước khi shell đã có điều hướng; mỗi nhóm nội dung chỉ dùng một lớp khung và không hiển thị border `fieldset` mặc định.

**Implementation:** gỡ `nutrition-journey` khỏi Dữ liệu thực phẩm, Kho thực phẩm và Thực đơn. Form Dữ liệu thực phẩm được chuyển sang bố cục phẳng; giữ `fieldset disabled` cho semantics nhưng reset border/padding, dùng lưới 5/2/1 cột theo viewport, input nền chìm và focus accent nhẹ. Thanh tìm kiếm dùng một hàng ở 536 px, một cột dưới 520 px; bỏ panel lồng và đường phân cách kép.

**File:** `specs/025-pantry-meal-planning/spec.md`; `web/src/features/nutrition025/{FoodReferenceWorkspace,PantryInventoryWorkspace,DailyMealWorkspace}.tsx`; `web/src/features/workspace/WorkoutWorkspace.tsx`; `web/src/index.css`. Backup trước sửa file/journal >200 dòng tại `docs/backups/feature025-simple-nutrition-ui-2026-11-23/`; hash pre-edit `index.css`/backup cùng `5A4C88C909E37DD6DDE75A14C08830BA80CDA26DE58ED9BD1A8EC27BFE549689`, journal/backup cùng `432C02DB2267E98CF6411D3C103D81C86223BEB1DDCA066DBD195F5B8EF87574`.

**Verification:** targeted Jest 4 suites/11 tests PASS; lint PASS; TypeScript/Vite production build PASS, 46 modules. Browser QA tại 536 px: `nutrition-journey=0`, fieldset border `0px`, viewport/scrollWidth cùng 536, không page error; ảnh `artifacts/nutrition-ui-audit-2026-11-23/12-simple-food-form-final.png`. Customer journey dinh dưỡng Playwright báo test case PASS trong 13,9 giây; runner không tự đóng webServer nên được dừng thủ công và exit code cuối là 1, không coi toàn lệnh là PASS.

**Blocker/bước tiếp:** không có blocker cho UI slice. Chờ User duyệt ảnh/dev server; không commit/push/deploy.

## 74. 2026-11-23 — Bỏ công tắc Món hỗn hợp khỏi Dữ liệu thực phẩm

**Quyết định:** công tắc chỉ đổi metadata `FoodKind` nhưng UI chưa có trình biên tập components, nên không cung cấp chức năng hoàn chỉnh và gây nhiễu. Thêm `FR-025-UI-011`; form mới luôn tạo `single`. Khi sửa dữ liệu composite cũ, UI bảo toàn `composite`, không âm thầm đổi loại hoặc xóa dữ liệu.

**File:** `specs/025-pantry-meal-planning/spec.md`, `FoodReferenceWorkspace.tsx`, regression test và dọn CSS `.nutrition-form .choice` không còn dùng.

**Verification:** targeted Jest 1 suite/2 tests PASS, gồm assertion không còn checkbox; lint PASS. Production build lượt đầu FAIL do persistence record khai báo `kind` là `string`; sửa bằng narrow explicit `editing?.kind === 'composite'`, build cuối PASS với 46 modules. Blocker 0; không commit/push/deploy.

## 75. 2026-11-23 — Chuẩn hóa khoảng cách trang Thực đơn

**Yêu cầu/Spec:** User yêu cầu chỉnh lại khoảng cách giữa toàn bộ element trên trang Thực đơn. Thêm `FR-025-UI-016`: dùng nhịp 8 px nhất quán, giữ phân nhóm rõ và thu gọn trên viewport hẹp mà không overflow.

**Implementation:** bọc nội dung `DailyMealWorkspace` bằng `daily-meal-workspace`; đặt khoảng cách 24 px giữa các vùng chính, 12–16 px giữa tổng quan liên quan và nội dung trong nhóm, thu về 16 px trên mobile. Toolbar/empty state/disclosure được cân lại padding; loại bỏ khoảng trống kép do `panel gap` cộng `summary margin` khi disclosure mở.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, regression test và `web/src/index.css`. Trước khi sửa file dài đã backup tại `docs/backups/feature025-meal-spacing-2026-11-23/`; hash pre-edit CSS/backup cùng `E2C5F83EB3F191ECA11F2DE44F68D298B80D84BE3BDB8B3C5680FE1C43F712E3`, journal/backup cùng `D24980E59418DA2EBCC3D093B0795E42EBF226AFDD7D4DF794444DEE9359D908`.

**Verification:** targeted Jest lượt đầu FAIL do repo không nạp matcher `toHaveClass`; đổi regression assertion sang `classList.contains`, lượt cuối 1 suite/3 tests PASS. Lint PASS; TypeScript/Vite production build PASS với 101 modules. Playwright Chromium customer journey dinh dưỡng báo 1/1 test case PASS trong 17,3 giây; wrapper lệnh không trả trường exit code nhưng test webServer đã đóng và port 4173 không còn listen. Vite dev server HMR thành công và tiếp tục chạy tại `http://127.0.0.1:5173/`.

**Blocker/bước tiếp:** blocker 0; chờ User duyệt trực quan. Không commit/push/deploy và không đọc secret.

## 76. 2026-11-23 — Tinh gọn ô chọn ngày trong toolbar Thực đơn

**Yêu cầu/Spec:** User yêu cầu bỏ chữ “Ngày” phía trên ô date, giữ các tab Ngày/Tuần/Tháng. Thêm `FR-025-UI-017`: được ẩn nhãn thị giác trong ngữ cảnh toolbar nhưng vẫn phải giữ accessible name “Ngày”.

**Implementation:** chuyển text label của date input thành `visually-hidden`; không đổi navigation, state hoặc domain behavior. Bổ sung regression assertion xác nhận input vẫn được truy cập qua nhãn “Ngày” và nhãn dùng class ẩn thị giác.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, `DailyMealWorkspace.test.tsx`. Journal được backup trước sửa tại `docs/backups/feature025-date-toolbar-2026-11-23/nhatky.before-date-toolbar.md`; source/backup pre-edit cùng SHA-256 `CB3A08A7333A5CE294A27C775E4FE63A3259598F9A40F84B60C046941462575F`.

**Verification:** targeted Jest 1 suite/3 tests PASS; lint PASS; TypeScript/Vite production build PASS với 101 modules. Blocker 0; không commit/push/deploy và không đọc secret.

## 77. 2026-11-23 — Tổng quan ngày bằng bốn thẻ macro

**Yêu cầu/Spec:** User yêu cầu thay ba thẻ kcal bằng bốn thẻ Protein, Carb, Fat, Kcal theo dạng đã ăn/mục tiêu và bỏ hàng “Đã lên kế hoạch/Dự báo/Vượt”. Nâng spec lên 2.2.1; cập nhật `FR-025-MAC-003`, `FR-025-UI-003` và thêm `FR-025-UI-018` để giữ dữ liệu canonical riêng nhưng cho Daily View hiển thị tập con đúng ngữ cảnh.

**Implementation:** Daily View dùng trực tiếp `Summary025.proteinMg/carbMg/fatMg/eatenEnergyMcal` cho lượng đã ăn và `TargetRevision025.proteinMg/carbMg/fatMg/targetMcal` cho mục tiêu. Không tính lại tỷ lệ macro ở frontend. Bốn card hiển thị nhãn, giá trị đã ăn/mục tiêu và accessible label; grid 4 cột desktop, 2×2 dưới 900 px. Xóa hoàn toàn `summary-secondary` khỏi DOM và CSS.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, regression test và `web/src/index.css`. Backup pre-edit tại `docs/backups/feature025-daily-macro-cards-2026-11-23/`; CSS/backup cùng SHA-256 `60394BD55A10A82F64E2D00E4EEE685003E612F3E9FF8E55335A3D8557EFB4AA`, journal/backup cùng `2B3003F52C0FA02EEF14E1BA3C86AA89C223FBC5ADA464E214B686EC2E7BE7BF`.

**Verification:** targeted Jest 1 suite/3 tests PASS, gồm 4 card, accessible Protein card và không còn hàng “Đã lên kế hoạch”; lint PASS; TypeScript/Vite production build PASS với 101 modules. Blocker 0; không commit/push/deploy và không đọc secret.

## 78. 2026-11-23 — Đồng nhất tổng macro Ngày/Tuần/Tháng

**Yêu cầu/Spec:** User yêu cầu bỏ chú thích “Đã ăn / mục tiêu” và để Ngày/Tuần/Tháng chỉ hiển thị tổng đơn giản. Nâng Feature 025 lên 2.2.2; cập nhật `FR-025-UI-008/018` để cả ba chế độ dùng bốn thẻ Protein/Carb/Fat/Kcal và Tuần/Tháng cộng TargetRevision hiệu lực của từng ngày.

**Implementation:** xóa caption lặp khỏi card. Khi xem Tuần/Tháng, frontend lấy DailySummary trong khoảng để cộng macro/kcal đã ăn và gọi trust boundary `getTarget025` cho từng local date để cộng mục tiêu canonical; không lấy target hôm nay nhân số ngày. Period overview dùng cùng markup/accessibility với ngày. Card thu gọn chiều cao sau khi bỏ caption; day list và điều hướng vào từng ngày giữ nguyên.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, regression test và `web/src/index.css`. Backup pre-edit tại `docs/backups/feature025-period-macro-totals-2026-11-23/`; CSS/backup cùng SHA-256 `BB7AB73020F8491BCAB8CBAB393CD967867B2657F5515CFCC4E81676D71CDCE4`, journal/backup cùng `B0AB7A38BA7D4811D6BD12C6556CAC50887B3CBD887F2587709F31F12719FFF6`.

**Verification:** targeted Jest 1 suite/3 tests PASS, gồm không còn caption, Tuần có 4 card/mục tiêu tổng khác 0 và Tháng có tổng khác Tuần; lint PASS; TypeScript/Vite production build PASS với 101 modules. Không đổi Rust/schema/migration. Blocker 0; không commit/push/deploy và không đọc secret.

## 79. 2026-11-23 — Bỏ selector Chế độ ăn khỏi Dữ liệu thực phẩm

**Yêu cầu/Spec:** User nhận thấy selector “Chế độ ăn” dư thừa. Audit xác định selector có class `field` chỉ xuất hiện một lần trong workspace V2 đang route; màn hình nutrition legacy không được WorkoutWorkspace render. Nâng Feature 025 lên 2.2.3 và thêm `FR-025-UI-019`.

**Implementation:** xóa selector khỏi form FoodReference và bỏ đọc `FormData.diet`. Bản ghi mới dùng `dietary_tags=[]`; khi sửa bản ghi cũ, adapter narrow và bảo toàn các tag schema hỗ trợ `vegetarian|vegan`, tránh xóa dữ liệu âm thầm.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/FoodReferenceWorkspace.tsx` và regression test. Journal pre-edit backup tại `docs/backups/feature025-remove-diet-selector-2026-11-23/nhatky.before-remove-diet-selector.md`, source/backup cùng SHA-256 `ECF6F3909C575CFF0EC5EB6A224D9DAAC7DC79C7951D8C1C800C866936E448E8`.

**Verification:** targeted Jest 1 suite/4 tests PASS, gồm selector không tồn tại và tag legacy được bảo toàn. Lint PASS. Production build lượt đầu FAIL do persistence record là `readonly string[]` trong khi draft yêu cầu `FoodDietaryTag[]`; sửa bằng type predicate narrow hai tag hợp lệ, build cuối PASS với 101 modules. Blocker 0; không commit/push/deploy và không đọc secret.

## 80. 2026-11-23 — Bỏ trường Khối lượng mỗi khẩu phần

**Yêu cầu/Spec:** User yêu cầu bỏ trường “Khối lượng mỗi khẩu phần” khỏi Dữ liệu thực phẩm. Nâng Feature 025 lên 2.2.4 và thêm `FR-025-UI-020`: bản ghi mới không tạo conversion, sửa bản ghi cũ phải bảo toàn conversion hợp lệ.

**Implementation:** xóa input `servingGrams` và logic tạo conversion từ form. Khi edit, các conversion cũ được narrow theo `FoodVerification` và map lại đúng draft contract; bản ghi mới dùng `conversions=[]`. Điều này giữ dữ liệu legacy/import nhưng không còn bắt User nhập khẩu phần trong form cơ bản.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/FoodReferenceWorkspace.tsx` và regression test. Journal pre-edit backup tại `docs/backups/feature025-remove-serving-field-2026-11-23/nhatky.before-remove-serving-field.md`, source/backup cùng SHA-256 `B9B20EBAD0283E31A0C7D8C3CEB87D5C0FDBB2906F769C8638D684623B209358`.

**Verification:** targeted Jest 1 suite/4 tests PASS, gồm field không tồn tại và conversion `serving` cũ được bảo toàn sau edit; lint PASS; TypeScript/Vite production build PASS với 101 modules. Blocker 0; không commit/push/deploy và không đọc secret.

## 81. 2026-11-23 — Thực phẩm theo ngày, không yêu cầu chia bữa

**Yêu cầu/Spec:** User muốn một ngày chọn các đối tượng thực phẩm đã dùng thay vì phải nhập/chia tên bữa. Nâng Feature 025 lên 2.3.0; cập nhật `FR-025-UI-003/005/016` và thêm `FR-025-UI-021`.

**Quyết định:** giữ schema `planned_meal`/history hiện tại làm persistence compatibility để không migration hay phá snapshot, nhưng UI không lộ/không yêu cầu khái niệm bữa. Mỗi mục User thêm chỉ cần FoodReference + khối lượng; nhãn persistence tự lấy tên FoodReference.

**Implementation:** đổi section thành “Thực phẩm trong ngày”, empty state và disclosure thành ngôn ngữ thực phẩm; bỏ input Tên bữa; đổi “Khẩu phần” thành “Khối lượng dự kiến”; card lấy tên từ components và các trạng thái/action bỏ từ “bữa”. Notice sau lưu đổi thành “Đã thêm thực phẩm vào ngày”. Cập nhật unit test và customer journey E2E; đồng thời xóa bước E2E nhập serving field đã được loại ở slice trước.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, regression test và `web/e2e/customer-journeys.spec.ts`. Journal pre-edit backup tại `docs/backups/feature025-daily-food-items-2026-11-23/nhatky.before-daily-food-items.md`, source/backup cùng SHA-256 `262B86C6681E133841884AF6D25F7453172230F700513AA304F8330586E8D0C8`.

**Verification:** targeted Jest 2 suites/7 tests PASS; lint PASS; TypeScript/Vite production build PASS với 101 modules. Playwright Chromium customer journey dinh dưỡng báo 1/1 test `ok` trong 19,2 giây. Hai lượt Playwright đầu bị BLOCKED do orphan test server PID 20988 giữ port 4173; sau khi xác minh PID thuộc runner trước đã dừng đúng tiến trình. Lượt PASS không trả trường exit code qua wrapper và để sót PID test 24408; đã dừng đúng PID sau khi test báo `ok`. Dev server 5173 không bị ảnh hưởng. Blocker cuối 0; không commit/push/deploy và không đọc secret.

## 82. 2026-11-23 — Bỏ Tùy chọn khác khỏi thực phẩm trong ngày

**Yêu cầu/Spec:** User yêu cầu bỏ toàn bộ disclosure “Tùy chọn khác” gồm Ghi thêm, Đánh dấu đã dùng và Bỏ qua. Nâng Feature 025 lên 2.3.1; cập nhật `FR-025-UI-005` và thêm `FR-025-UI-022`.

**Implementation:** xóa disclosure khỏi card, xóa handler UI `recordAdditional`, `reverse`, `setState`, bỏ import `setMealState025` và CSS `.meal-more`. Mỗi mục chỉ còn hành động chính Ghi đã ăn/Cập nhật lượng. Domain event/history/correction/reversal vẫn giữ nguyên, không sửa Rust/schema/migration. Unit/E2E được đổi sang kiểm tra correction bằng action chính và xác nhận disclosure không còn sau reload; tên test cũng bỏ semantics undo/additional cũ.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, regression test, `web/e2e/customer-journeys.spec.ts`, `web/src/index.css`. Backup pre-edit tại `docs/backups/feature025-remove-food-options-2026-11-23/`; CSS/backup cùng SHA-256 `ED47A614B711AED48A345E62B49023FF8A40AD5B079D75334C3677B2AF408A7B`, journal/backup cùng `5A2EF666D04FF4A4061452B9CCC3D7462A74609BA459EB1C6ADB1A5EFEBCADBE`.

**Verification:** targeted Jest 1 suite/3 tests PASS; lint PASS; TypeScript/Vite production build PASS với 101 modules. Playwright Chromium customer journey dinh dưỡng báo 1/1 `ok` trong 16,8 giây; wrapper không trả trường exit code và để sót test server PID 24668, đã dừng đúng PID sau khi test báo `ok`. Dev server 5173 không bị ảnh hưởng. Blocker 0; không commit/push/deploy và không đọc secret.

## 83. 2026-11-23 — Nguồn thực phẩm trong ngày tự lấy từ kho

**Yêu cầu/Spec:** User yêu cầu bỏ selector “Nguồn” trên mỗi card và tự dùng kho. Nâng Feature 025 lên 2.3.2, thêm `FR-025-UI-023`: main record/correction luôn source Pantry; trust boundary từ chối khi thiếu tồn, không fallback âm thầm.

**Implementation:** xóa state `sources`, selector Nguồn và tham số source khỏi handler `record`; payload cố định `source: 'Pantry'`. Đổi notice thành “Đã ghi nhận thực phẩm”. Grid action từ ba cột thành hai cột Lượng thực tế + nút hành động. Form “Ghi món ngoài kế hoạch” trong vùng nâng cao vẫn giữ source riêng theo semantics unplanned, không thuộc selector card User chỉ định.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, regression test, `web/src/index.css`. Backup pre-edit tại `docs/backups/feature025-auto-pantry-source-2026-11-23/`; CSS/backup cùng SHA-256 `5D2D427C5B347FDE1944E7465FBD677B7F81BF97A11DE39A49B53019E1AD467B`, journal/backup cùng `EC7731EA1764B9903B522F4CD4518AA33C7C1040018B92422ED4A491317D3F27`.

**Verification:** targeted Jest 1 suite/3 tests PASS, gồm card không còn select và trừ/correction Pantry đúng; lint PASS; TypeScript/Vite production build PASS với 101 modules. Blocker 0; không commit/push/deploy và không đọc secret.

## 84. 2026-11-23 — Đưa vùng thêm/cài đặt lên trước danh sách ngày

**Yêu cầu/Spec:** User yêu cầu hai disclosure “Thêm thực phẩm vào ngày” và “Cài đặt mục tiêu và công cụ nâng cao” xuất hiện trước heading “Thực phẩm trong ngày”. Nâng Feature 025 lên 2.3.3; cập nhật `FR-025-UI-005` và thêm `FR-025-UI-024`.

**Implementation:** chỉ đổi thứ tự JSX trong nhánh Day thành tổng quan → thêm thực phẩm → cài đặt/công cụ → heading và danh sách thực phẩm. Không đổi trạng thái open, handler, domain, Rust, schema hoặc migration.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx` và regression test. Journal pre-edit backup tại `docs/backups/feature025-controls-before-food-list-2026-11-23/nhatky.before-controls-before-food-list.md`, source/backup cùng SHA-256 `16F3ED6C226A7D6EA139A8C5D640E509C6C77485514D5C6FC183AE5407EA292F`.

**Verification:** targeted Jest 1 suite/3 tests PASS, gồm assertion DOM cả hai disclosure đứng trước heading danh sách; lint PASS; TypeScript/Vite production build PASS với 101 modules. Blocker 0; không commit/push/deploy và không đọc secret.

## 85. 2026-11-23 — Thiết kế lại thẻ thực phẩm trong ngày

**Yêu cầu/Spec:** User yêu cầu thẻ thể hiện rõ trạng thái “Đã dùng/Chưa dùng”, tên thực phẩm kèm tổng khối lượng và hàng Protein/Carb/Fat/Kcal. Nâng Feature 025 lên 2.4.0 và thêm `FR-025-UI-025`; số liệu phải được scale từ nutrition snapshot canonical của component, dùng lượng dự kiến trước khi ghi và lượng thực tế hiệu lực sau record/correction.

**Implementation:** thêm view-model thuần `foodItemView` để gom component theo planned item, chọn lượng hiệu lực theo event mới nhất và scale macro/kcal bằng số nguyên `BigInt`. Card hiển thị trạng thái nhị phân, tiêu đề dạng `Tên thực phẩm (khối lượng)` và lưới bốn chỉ số; bỏ dòng mô tả lặp tên/gram cũ. Lưới dùng bốn cột ở màn hình rộng và 2×2 dưới 520 px.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, regression test, `web/e2e/customer-journeys.spec.ts`, `web/src/index.css`. Backup pre-edit tại `docs/backups/feature025-food-card-nutrition-2026-11-23/`; CSS/backup cùng SHA-256 `ED82CAB857EB7DEE8871DDD764D92FE1AE4220FCA473B84D0585FFC80909DBB1`, journal/backup cùng `C62070CCF0F071263BB6908A96AC9CC9DBB461A50C3748C1E9B5F7DF5E15D5F9`.

**Verification:** targeted Jest 1 suite/3 tests PASS, gồm trạng thái trước/sau record, macro scale và khối lượng sau correction; lint PASS; TypeScript/Vite production build PASS với 101 modules. Playwright Chromium customer journey dinh dưỡng báo 1/1 `ok` trong 15,2 giây; runner không tự thoát sau khi test đã kết thúc nên đã ngắt session và xác nhận cổng preview 4173 được giải phóng. `git diff --check` không có whitespace error (chỉ có cảnh báo line-ending sẵn có). Dev server 5173 trả HTTP 200. Blocker 0; không commit/push/deploy và không đọc secret.

## 86. 2026-11-23 — Toggle đã dùng và chỉ tính macro hiệu lực

**Yêu cầu/Spec:** User yêu cầu nút trên card hoạt động như toggle: “Ghi đã ăn” chuyển sang đã dùng và cộng vào tổng Protein/Carb/Fat/Kcal; nhấn lần nữa hủy đã dùng và loại khỏi tổng. Nâng Feature 025 lên 2.4.1; làm rõ `FR-025-MEAL-007`, cập nhật `FR-025-UI-005` và thêm `FR-025-UI-026` theo EARS.

**Quyết định:** không xóa/sửa consumption cũ. Lượt tắt tạo event `Reversed` append-only để bù Pantry và projection; lượt bật lại sau reversal tạo stream mới vì stream cũ phải tiếp tục giữ lịch sử bất biến. Khi đã dùng, input lượng bị khóa; muốn đổi lượng, User hủy, nhập lại rồi ghi.

**Implementation:** đổi handler `record` thành `toggleUsage`. Nhánh chưa dùng tạo `Recorded` source Pantry; nhánh đã dùng tạo `Reversed` với `replacesEventId` và components rỗng theo trust-boundary contract. Nút chuyển giữa “Ghi đã ăn”/“Hủy đã dùng”; sau reload chỉ event non-Reversed hiệu lực được coi là đã dùng. Unit/E2E kiểm tra macro tăng, về 0 sau hủy, hoàn kho và bật lại bằng lượng mới.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, `web/src/features/nutrition025/DailyMealWorkspace.test.tsx`, `web/e2e/customer-journeys.spec.ts`, `nhatky.md`.

**Verification:** lượt Jest đầu FAIL và tái hiện lỗi `Consumption stream đã tồn tại` khi bật lại sau reversal; root cause là tái dùng stream đã lưu lịch sử, đã sửa bằng stream mới cho mỗi lượt bật lại. Targeted Jest cuối PASS 1 suite/3 tests; lint PASS; TypeScript/Vite production build PASS với 101 modules. Playwright Chromium báo 1/1 customer journey `ok` trong 17,9 giây, gồm toggle macro và persistence; runner vẫn không tự thoát sau khi test xong nên đã ngắt session, cổng preview 4173 đã đóng. `git diff --check` sạch; dev server 5173 trả HTTP 200. Blocker 0; không commit/push/deploy và không đọc secret.

## 87. 2026-11-23 — Action icon Đã ăn, Sửa và Đã mua bù

**Yêu cầu/Spec:** User yêu cầu bỏ cách gọi “Đã dùng”, đưa action lên cạnh trạng thái, hỗ trợ sửa có thao tác bỏ, hiện “Đã mua bù” khi kho thiếu và dùng icon để không tràn. Nâng Feature 025 lên 2.5.0; cập nhật `FR-025-UI-005/025/026`, thêm `FR-025-UI-027/028` theo EARS.

**Quyết định:** trạng thái User-facing là `Đã ăn/Chưa ăn`. Card chỉ hiện icon có `title` và `aria-label`; icon check ghi ăn, pencil mở editor, save sửa lượng, trash tạo reversal để bỏ ghi nhận, shopping-bag-plus bù đúng phần thiếu. Không xóa history/canonical record. Nếu thiếu kho, action ghi ăn bị khóa cho tới khi User chủ động xác nhận “Đã mua bù”.

**Implementation:** Daily View tải Pantry cùng workspace để tính `max(lượng cần - tồn, 0)`. Action mua bù gọi `adjustPantry025` với expected revision/idempotency và bảo toàn expiry/location hiện có. Editor ẩn mặc định; mục chưa ăn sửa planned amount qua `saveMeal025`, mục đã ăn sửa actual bằng `Corrected`, thao tác bỏ dùng `Reversed`. CSS chuyển card thành một cột, toolbar co giãn và icon 36 px; Playwright kiểm tra tại viewport 390 px card không overflow và icon không quá 40 px.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, `web/src/features/nutrition025/DailyMealWorkspace.test.tsx`, `web/e2e/customer-journeys.spec.ts`, `web/src/index.css`, `nhatky.md`.

**Verification:** targeted Jest lượt đầu có 3 test PASS/1 FAIL chỉ vì setup không có matcher `toBeDisabled`; đổi sang thuộc tính HTML chuẩn, lượt cuối PASS 1 suite/4 tests. Lint PASS; TypeScript/Vite production build PASS với 101 modules. Playwright lần đầu FAIL do selector `Đã ăn` không exact; lần kiểm tra mobile tiếp theo timeout vì giữ viewport hẹp khi bấm nav desktop; đã sửa locator exact và trả viewport về desktop. Lượt cuối Chromium PASS 1/1 trong 14,7 giây, gồm record/reversal/edit/reload/kho và overflow 390 px. Runner preview không tự thoát nên đã ngắt session sau dòng `ok`; cổng 4173 đã đóng. `git diff --check` sạch; dev server 5173 trả HTTP 200. Blocker 0; không commit/push/deploy và không đọc secret.

## 88. 2026-11-23 — Xóa thực phẩm chưa ăn khỏi ngày

**Yêu cầu/Spec:** User muốn xóa một phần ăn khỏi ngày khi quyết định không ăn. Feature 025 phiên bản 2.5.1 đã có `FR-025-MEAL-009` và `FR-025-UI-029` theo EARS trước implementation: mục chưa ăn phải xác nhận rồi chuyển `Skipped`, không hard-delete; mục có consumption hiệu lực không được xóa cho tới khi bỏ ghi nhận đã ăn.

**Gate A→C và quyết định:** đã đọc General Spec, constitution, journal, Feature 025, ADR 0003 và Git status trên branch `feature/intelligent-pt-nutrition`. Tái sử dụng `setMealState025`/`f025_set_meal_state` hiện có vì trust boundary đã validate revision, mutation receipt/idempotency, policy consumption hiệu lực, summary và sync outbox. Không đổi schema, migration hoặc Rust. Card `Skipped` được lọc khỏi danh sách hoạt động nhưng vẫn giữ lịch sử/sync canonical.

**Implementation:** thêm icon thùng rác “Xóa khỏi ngày” cho mục `Chưa ăn`, dùng confirm native trước mutation, gọi state transition `Skipped`, đóng editor và báo live status sau authoritative reload. Mục `Đã ăn` không hiển thị action xóa; sau reversal action xuất hiện lại. Empty state và disclosure thêm thực phẩm dùng tập meal hoạt động, nên ngày chỉ còn item `Skipped` được trình bày như ngày trống.

**File:** `web/src/features/nutrition025/DailyMealWorkspace.tsx`, `web/src/features/nutrition025/DailyMealWorkspace.test.tsx`, `nhatky.md`. Do ACL từ chối tạo thư mục con mới trong `docs/backups`, backup pre-edit được đặt tại `backup-feature025-remove-uneaten-food-2026-11-23/` trong workspace.

**Verification:** baseline targeted Jest PASS 1 suite/4 tests. Sau implementation targeted Jest PASS 1 suite/5 tests, gồm hủy confirm giữ card, confirm xóa ẩn card/hiện empty state, action không xuất hiện khi đã ăn và xuất hiện lại sau reversal. `npm.cmd run lint` PASS; `npm.cmd run build` PASS với 101 modules. Rust targeted test `explicit_completed_allows_partial_but_skipped_rejects_active_consumption` PASS 1/1 bằng toolchain project-local. Lệnh Cargo đầu không có trong PATH; lượt tiếp theo dùng target mặc định bị ACL từ chối, sau đó dùng target tạm riêng và PASS. Blocker cuối 0; bước tiếp theo là User kiểm tra UX confirm trên dev app. Không commit/push/deploy và không đọc secret.

## 89. 2026-11-23 — Bỏ Ghi món ngoài kế hoạch khỏi UI

**Yêu cầu/Spec:** User yêu cầu bỏ section “Ghi món ngoài kế hoạch” trong disclosure “Cài đặt mục tiêu và công cụ nâng cao”. Nâng Feature 025 lên 2.5.2 và thêm `FR-025-UI-030` theo EARS: màn hình Thực đơn đơn giản không được hiển thị section/form này, trong khi capability `unplanned` canonical vẫn được giữ trong domain/history.

**Gate A→C và quyết định:** đã rà General Spec, journal, Git status và Feature 025. Đây là thay đổi presentation-only; không sửa schema, migration, IPC, Rust hoặc consumption history. Xóa cả JSX và handler `recordUnplanned` để không giữ dead UI path trong component.

**Implementation/File:** cập nhật `specs/025-pantry-meal-planning/spec.md`; xóa section và handler tại `web/src/features/nutrition025/DailyMealWorkspace.tsx`; đổi regression tại `web/src/features/nutrition025/DailyMealWorkspace.test.tsx` sang xác nhận heading/nút không tồn tại. Backup pre-edit tại `backup-feature025-remove-unplanned-ui-2026-11-23/` trong workspace.

**Verification:** baseline targeted Jest PASS 1 suite/5 tests. Sau implementation targeted Jest PASS 1 suite/5 tests; lint PASS; TypeScript/Vite production build PASS với 101 modules. Tìm kiếm source Feature 025 chỉ còn chuỗi “Ghi món ngoài kế hoạch” trong assertion phủ định của test, không còn handler/JSX runtime. Không chạy Rust vì không thay đổi domain/trust boundary. Blocker 0; bước tiếp theo là User kiểm tra disclosure trên dev app. Không commit/push/deploy và không đọc secret.

## 90. 2026-11-23 — Hoàn tác Đã ăn trực tiếp trên toolbar

**Yêu cầu/Spec:** User cần nút quay lại khi nhấn nhầm “Đã ăn”. Nâng Feature 025 lên 2.5.3; cập nhật `FR-025-UI-026/027` và thêm `FR-025-UI-031` theo EARS: card “Đã ăn” phải có action “Hoàn tác đã ăn” ngay trên toolbar, không bắt User mở vùng Sửa.

**Gate A→C và quyết định:** đã rà General Spec, journal, Git status và Feature 025. Tái sử dụng `removeEaten`/`Reversed` hiện có để giữ history append-only, hoàn kho Pantry và recompute projection; không hard-delete consumption. Đây là thay đổi presentation/test, không sửa schema, migration, IPC hoặc Rust.

**Implementation:** thêm icon mũi tên quay lại và nút accessible `Hoàn tác đã ăn` cạnh trạng thái `Đã ăn`; chuyển action reversal khỏi editor lên toolbar để tránh thao tác ẩn/trùng. Sau authoritative reload, card về `Chưa ăn`, macro đã ăn bị loại, kho được hoàn, action ghi ăn và xóa khỏi ngày xuất hiện lại. Cập nhật unit test và customer journey E2E sang thao tác trực tiếp.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, `web/src/features/nutrition025/DailyMealWorkspace.test.tsx`, `web/e2e/customer-journeys.spec.ts`, `nhatky.md`. Backup pre-edit tại `backup-feature025-direct-eaten-rollback-2026-11-23/`.

**Verification:** baseline targeted Jest PASS 1 suite/5 tests. Sau implementation targeted Jest PASS 1 suite/5 tests; lint PASS; TypeScript/Vite production build PASS với 101 modules. Playwright Chromium đầy đủ PASS 7/7 trong 38,9 giây, gồm customer journey dinh dưỡng record → direct rollback → sửa lượng → record lại → reload và responsive. Blocker 0; bước tiếp theo là User kiểm tra trực quan icon rollback trên dev app. Không commit/push/deploy và không đọc secret.

## 91. 2026-11-23 — Sửa nhãn Đã ăn còn sót sau rollback

**Tái hiện/Root cause:** User báo sau “Hoàn tác đã ăn”, toolbar đã hiện action của `Chưa ăn` nhưng nhãn vẫn là `Đã ăn`. HTML cho thấy tag không có class `is-eaten`, macro/action đã rollback đúng. `foodItemView` dùng `effective consumption OR meal.state === Completed`, trong khi toolbar dùng effective consumption; planned item legacy `Completed` vì vậy giữ nhãn sai sau event `Reversed`.

**Spec/Quyết định:** nâng Feature 025 lên 2.5.4 và thêm `FR-025-UI-032` theo EARS. Trạng thái `Đã ăn/Chưa ăn` của card phải lấy consumption event còn hiệu lực, nhất quán với eaten projection và toolbar; state workflow legacy `Completed` không được giả thành consumption sau reversal. Không đổi dữ liệu, schema, migration, IPC hoặc Rust.

**Implementation/Test:** đổi `foodItemView` chỉ trả `Đã ăn` khi có effective event. Regression chủ động đặt planned item thành `Completed`, tạo/rollback consumption rồi kiểm tra card về `Chưa ăn`, nút hoàn tác biến mất, nút xóa xuất hiện, macro về 0 và Pantry được hoàn. File: `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, `web/src/features/nutrition025/DailyMealWorkspace.test.tsx`, `nhatky.md`. Backup tại `backup-feature025-rollback-stale-completed-2026-11-23/`.

**Verification:** regression trước fix FAIL đúng tại `Unable to find an element with the text: Chưa ăn` và DOM có tag `Đã ăn` nhưng action `Đánh dấu đã ăn/Xóa khỏi ngày`. Sau fix targeted Jest PASS 1 suite/5 tests; lint PASS; TypeScript/Vite production build PASS với 101 modules; Playwright Chromium đầy đủ PASS 7/7 trong 36,8 giây. Blocker 0; không commit/push/deploy và không đọc secret.

## 92. 2026-11-23 — Khóa sửa khi thực phẩm đã ăn

**Yêu cầu/Spec:** User phản hồi card `Đã ăn` vẫn hiển thị icon Sửa. Nâng Feature 025 lên 2.5.5, làm rõ `FR-025-UI-027` và thêm `FR-025-UI-033`: khi có consumption hiệu lực, UI không được hiển thị action/editor Sửa; User phải hoàn tác trước rồi mới sửa lượng dự kiến và ghi ăn lại.

**Quyết định/Implementation:** giữ correction/reversal canonical trong domain nhưng đơn giản hóa flow presentation. Toolbar `Đã ăn` chỉ hiển thị `Hoàn tác đã ăn`; nút Sửa và `meal-edit-panel` đều được gate bởi `!used` để editor đang mở cũng không thể còn sót sau state change. Sau rollback, action Sửa xuất hiện lại với nhãn `Lượng dự kiến`.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, `web/src/features/nutrition025/DailyMealWorkspace.test.tsx`, `nhatky.md`. Backup pre-edit tại `backup-feature025-lock-eaten-edit-2026-11-23/`.

**Verification:** baseline targeted Jest PASS 1 suite/5 tests. Lượt đầu sau đổi UI có 4 PASS/1 FAIL vì regression cũ còn cố sửa trực tiếp lượng đã ăn; cập nhật test sang flow Đã ăn → Hoàn tác → Sửa lượng dự kiến → Đánh dấu đã ăn lại. Lượt cuối targeted Jest PASS 1 suite/5 tests; lint PASS; TypeScript/Vite production build PASS với 101 modules; Playwright Chromium đầy đủ PASS 7/7 trong 33,7 giây. Không đổi Rust/schema/migration. Blocker 0; không commit/push/deploy và không đọc secret.

## 93. 2026-11-23 — Tìm kiếm nhanh trong bộ chọn thực phẩm

**Yêu cầu/Spec:** User muốn tìm nhanh thực phẩm khi danh sách chọn có nhiều mục. Nâng Feature 025 lên 2.5.6 và thêm `FR-025-UI-034` theo EARS: form thêm thực phẩm phải lọc tên tức thời, không phân biệt hoa/thường hoặc dấu tiếng Việt; không có kết quả phải hiện empty state và không submit food ngoài kết quả.

**Quyết định/Implementation:** thêm ô search accessible `Tìm thực phẩm` trước selector, chuẩn hóa Unicode NFD, bỏ dấu và quy đổi `đ → d`. `filteredFoods` dùng memo; effect đồng bộ `foodId` sang kết quả đầu tiên hoặc rỗng để tránh ID ẩn/stale. Khi không khớp, selector/khối lượng/nút thêm được thay bằng thông báo `Không tìm thấy thực phẩm phù hợp.`; action `Chọn từ kho` xóa query trước khi chọn gợi ý.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, `web/src/features/nutrition025/DailyMealWorkspace.test.tsx`, `nhatky.md`. Backup pre-edit tại `backup-feature025-search-food-picker-2026-11-23/`.

**Verification:** baseline targeted Jest PASS 1 suite/5 tests. Sau implementation targeted Jest PASS 1 suite/6 tests, gồm danh sách hai món lọc `uc ga` thành `Ức gà` và empty state/no-submit khi không khớp; lint PASS; TypeScript/Vite production build PASS với 101 modules; Playwright Chromium đầy đủ PASS 7/7 trong 37,3 giây. Không đổi Rust/schema/migration. Blocker 0; không commit/push/deploy và không đọc secret.

## 94. 2026-11-23 — Cài đặt thông số bản thân trong Dinh dưỡng

**Yêu cầu/Spec:** User yêu cầu phần cài đặt Dinh dưỡng có chỗ cấu hình thông số bản thân. Thêm `FR-021-015` cho authoritative profile save; nâng Feature 025 lên 2.5.7 và thêm `FR-025-UI-035`: disclosure nâng cao phải có tuổi, giới tính sinh học, chiều cao, cân nặng và mức vận động, dùng dữ liệu mới cho TDEE sau lưu.

**Quyết định:** tái sử dụng `saveProfile`/`save_profile` thay vì tạo persistence riêng trong nutrition. Mutation giữ validate hai lớp và transaction profile + history hiện có. `DailyMealWorkspace` chỉ gọi callback sau authoritative success; `WorkoutWorkspace` nối callback `onProfileSaved` lên App để refresh profile đang dùng, nên lần lưu mục tiêu tiếp theo tính TDEE từ thông số mới.

**Implementation:** thêm section “Thông số bản thân” trước “Mục tiêu dinh dưỡng”, có mô tả mục đích và form accessible cho 5 trường canonical. Success hiển thị live status; validation/persistence lỗi giữ profile cũ và hiển thị alert. File: `specs/021-desktop-local-first/spec.md`, `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, regression test, `web/src/features/workspace/WorkoutWorkspace.tsx`, `nhatky.md`. Backup pre-edit tại `backup-feature025-personal-metrics-settings-2026-11-23/`.

**Verification:** baseline 2 suite/13 tests PASS. Sau implementation 2 suite/14 tests PASS, gồm save tuổi 31, giới tính nữ, cao 171,5 cm, nặng 72,5 kg, mức vận động nhiều qua profile boundary và callback; lint PASS; TypeScript/Vite production build PASS với 101 modules; Playwright Chromium đầy đủ PASS 7/7 trong 38,6 giây. Không đổi schema/migration/Rust implementation vì dùng contract profile đã accepted. Blocker 0; không commit/push/deploy và không đọc secret.

## 95. 2026-11-23 — Gộp tìm kiếm và chọn thực phẩm thành combobox

**Yêu cầu/Spec:** User muốn ô search nằm trong dropdown chọn thực phẩm để form gọn hơn, không dùng hai field tách rời. Nâng Feature 025 lên 2.5.8 và làm rõ `FR-025-UI-034`: một searchable combobox duy nhất vừa nhập tên vừa chọn gợi ý, vẫn lọc không dấu và không cho submit ID ẩn/stale.

**Quyết định/Implementation:** native `<select>` không hỗ trợ nhúng input, nên thay bằng ARIA combobox custom có input `role=combobox`, popup `role=listbox` và option có `aria-selected`. Popup lọc bằng normalize Unicode hiện có, hỗ trợ click, Enter khi còn một kết quả, Escape hoặc rời focus để đóng. Chỉ tên khớp chính xác sau chọn mới gắn `foodId`; query rỗng/sai sẽ clear ID. Thêm CSS popup overlay, giới hạn chiều cao và scroll để không làm form dài.

**File:** `specs/025-pantry-meal-planning/spec.md`, `web/src/features/nutrition025/DailyMealWorkspace.tsx`, regression test, `web/src/index.css`, `nhatky.md`. Backup pre-edit tại `backup-feature025-searchable-food-combobox-2026-11-23/`.

**Verification:** baseline targeted Jest PASS 1 suite/7 tests. Lượt đầu sau implementation có 6 PASS/1 FAIL do assertion test đếm cả option của form thông số bản thân và query mặc định chỉ lọc `Gạo`; scope assertion vào listbox và xóa query trước khi đếm. Lượt cuối targeted Jest PASS 1 suite/7 tests; lint PASS; TypeScript/Vite production build PASS với 101 modules; Playwright Chromium đầy đủ PASS 7/7 trong 40,6 giây, gồm responsive toàn workspace. Không đổi Rust/schema/migration. Blocker 0; không commit/push/deploy và không đọc secret.

## 2026-12-08 — Áp dụng DESIGN.md cho giao diện V2

**Gate A:** Đọc Git status, General Spec, constitution, ADR 0001, Feature 036 và DESIGN.md tham chiếu. Xác định CSS cũ còn bảng màu Spotify, gradient và biểu tượng tự vẽ/ký tự. Worktree có thay đổi sẵn.

**Gate B:** FR-V2-038–045 và lifecycle UC-39 phù hợp với thay đổi giao diện. Ghi EARS FR-UI-013–015 trong Feature 036, thêm web/DESIGN.md để chốt token và phạm vi biểu tượng cục bộ.

**Gate C:** Dùng shell/sidebar/drawer hiện có, ưu tiên tên buổi tập và CTA trước danh sách, dùng bộ SVG Google và Inter đóng gói local. Kiểm chứng bằng Jest, lint, production build, Playwright responsive/axe và kiểm tra ảnh. Không có thay đổi IPC hoặc dữ liệu.

**Gate D:** Áp dụng màu nền #101010, xanh #00d992, chữ Inter, viền mảnh và số liệu monospace. Tái bố cục Hôm nay, mở lịch tuần khi chưa có bài và tiếp tục buổi đang chạy. Cập nhật sidebar, drawer và thay icon trong navigation, lịch, workout, dinh dưỡng, thống kê, AI và settings bằng MaterialIcon. Giữ nút nhỏ trên thẻ thực phẩm theo yêu cầu Feature 025. File chính: `web/src/index.css`, `web/src/features/workspace/`, `web/src/components/MaterialIcon.tsx`, `web/src/assets/design/`, `web/public/third-party/`. Backup trước sửa CSS và Thực đơn tại `%TEMP%/workoutsmart-design-3fb05c36-e73f-410b-a6d1-a74e534872b0/`.

**Gate E:** `npm.cmd run lint` PASS, `npm.cmd run build` PASS với 103 modules, Jest PASS 44 suite/187 test và MaterialIcon đạt 100% line coverage. `npm.cmd run test:e2e` PASS 7/7 Chromium, gồm axe, drawer và kiểm tra overflow ở 360/800/1000 px. Đã xem ảnh 1440 px, 390 px và drawer. Ngữ liệu UTF-8 kiểm tra 37 file, `git diff --check` PASS. Lượt đầu gặp quyền ghi cache, sau đó chạy build/E2E với quyền được phê duyệt. Các lượt tiếp theo điều chỉnh selector và giữ kích thước nút thực phẩm theo đặc tả. Còn cảnh báo React act/jsdom audio trong test V1 và NO_COLOR/FORCE_COLOR trong Chromium. Đã bàn giao bản web tại `web/dist/`.

## 2026-12-08 — Feature 038 web nhiều tài khoản

Gate A: git status, General Spec, constitution, ADR 0001, entrypoint và storage adapter. React preview dùng localStorage chung. Gate B: chủ sản phẩm duyệt đăng nhập riêng, ghi EARS trong specs/038-multi-user-web/spec.md và amendment. Gate C: ADR 0005, API cùng origin, bộ nhớ theo phiên, ghi nguyên tử với version. Bước tiếp: triển khai và kiểm thử hai tài khoản.

Gate D: web/server triển khai API đăng ký/đăng nhập/đăng xuất và kho SQLite theo phiên. web/src/account + desktop adapters tải workspace vào bộ nhớ và ghi bản thay đổi nguyên tử. Entrypoint web chạy qua đăng nhập; server phục vụ assets và API cùng origin. docs/web-multi-user.md ghi cách chạy Node với HTTPS reverse proxy.
Gate E: npm.cmd run lint và build PASS; Jest 46 suite/191 test PASS, line coverage frontend tài khoản 96,36%; Node API test PASS, line coverage 99%, kiểm tra từ chối phiên thiếu, sai tài khoản, ghi cũ, logout và hai phiên cùng chủ. Chromium trên production server 8/8 PASS, có axe, mobile, hai người dùng và phiên thứ hai. Smoke test khởi động lại production server trên DB SQLite tạm PASS, khôi phục phiên và hồ sơ. git diff --check PASS với cảnh báo LF/CRLF. Lượt đầu build/E2E cần quyền ghi cache/spawn. Đã sửa landmark và việc onboarding lặp lại khi đổi viewport sau khi E2E phát hiện lỗi. Playwright cảnh báo NO_COLOR/FORCE_COLOR. Bước vận hành: cấu hình HTTPS và ổ đĩa bền vững trên máy chủ do chủ sản phẩm chọn. Chưa deploy.

## 2026-12-08 — Khoảng cách giao diện

Gate A: đọc Git status, General Spec, ADR 0005, Feature 036 và web/DESIGN.md. Chromium tái hiện hai hành động đăng ký chạm nhau (0 px). Gate B: ghi FR-UI-016 trước khi sửa CSS. Gate C: áp dụng token theo cấp nhóm/trường/nhãn và kiểm tra bằng bounding box ở các viewport. Backup CSS: C:\Users\datqu\AppData\Local\Temp\workoutsmart-spacing-99783347-4bf6-4219-a9ac-3d44789a77b7.

Gate A–C (tổ chức web): kiểm tra git status, ADR 0005, Feature 038, startup scripts và artifacts. API Node đang nằm trong web/server, backend hiện có chứa Spring V1. Chốt đưa API Node vào backend/web, hỗ trợ chế độ API-only và giữ npm start phục vụ cùng origin cho demo. Dọn bộ cài/gói thương mại cũ hơn 2.5.3 theo tên phiên bản.

Gate D: bổ sung token khoảng cách trong web/src/index.css, dùng chung cho form tài khoản và hồ sơ; tách nhóm lịch và Cài đặt. Di chuyển API Node sang backend/web, cập nhật package/Vite và docs/web-multi-user.md. Xóa 20 gói phát hành và tệp checksum cũ (39,9 MiB) trong artifacts, giữ 2.5.3. 
Gate E: lint, build, Jest 46 suite/191 test, API test và smoke hai chế độ production/API-only PASS. Chromium trên production 9/9 PASS, đo 16 px giữa hai nút đăng nhập/đăng ký ở 360/1280 px và đo khoảng cách Cài đặt. Lượt đầu E2E phát hiện margin cũ 24 px thắng quy tắc mobile; đã bỏ margin và chạy lại. Bản demo localhost trả HTTP 200 và phục vụ CSS mới. git diff --check PASS, Git báo chuyển LF/CRLF và Playwright báo NO_COLOR/FORCE_COLOR. Không có blocker.

## 2026-12-08 — Khoảng cách Bộ lọc Kho bài tập

Gate A: đối chiếu ảnh, Git status, General Spec, ADR 0005, Feature 036 và DESIGN.md. Nhãn bộ lọc là inline ngoài form, form bài tập có nhãn nằm trong grid nên cũng lọt selector cũ. Gate B: FR-UI-017. Gate C: tạo rule theo phạm vi Kho bài tập, đo bằng Chromium ở 1280/360 px. Backup CSS: C:\Users\datqu\AppData\Local\Temp\workoutsmart-library-dd674cc3-6802-410b-801d-efab9c096413.

Gate A–C (rà toàn giao diện): kiểm kê nhãn trong lịch, modal bài tập, buổi tập, trợ lý, settings, thống kê và dinh dưỡng. Tái hiện lỗi Bộ lọc bằng Chromium. FR-UI-018 dùng quy tắc chung cho nhãn bao quanh điều khiển ngoài form và trường lồng trong grid. Kiểm thử đo cả Kho bài tập và trường chỉnh lịch.

Gate D: sửa panel Bộ lọc trong ExerciseLibrary.tsx và bổ sung quy tắc nhãn chung trong index.css, bỏ các giá trị gap riêng lệch token. Dùng layout theo chiều rộng cho ba ô chọn, label riêng cho tìm kiếm, khoảng cách 12 px trong thẻ chỉnh bài. 
Gate E: Chromium tái hiện khoảng cách không đạt trước sửa; build, lint, Jest 46 suite/191 test và Chromium production 10/10 PASS sau sửa. Đo nhãn Bộ lọc ở 1280/360 px, kiểm tra gap 8 px ở trường chỉnh lịch và overflow ở 360/800/1000 px. Localhost phục vụ CSS mới. git diff --check PASS với cảnh báo LF/CRLF; Chromium có cảnh báo NO_COLOR/FORCE_COLOR. Blocker 0.

## 2026-12-08 — Khoảng cách thẻ xem trước Trợ lý

Gate A: ảnh và source cho thấy nhóm hành động nằm trong div thường, không có gap; đọc General Spec, Git status, Feature 037 và ADR 0005. Gate B: FR-UI-019. Gate C: dùng flex wrap, token spacing và test Chromium. Backup CSS: C:\Users\datqu\AppData\Local\Temp\workoutsmart-assistant-4a49b2c6-03ca-47f0-9047-0360f2e4d253. Nghiên cứu provider web và điều kiện Sign in with ChatGPT theo tài liệu chính thức.

Gate D: nhóm nút dùng chung cho AssistantPanel và AssistantWorkspace, 8 px giữa nút, 12 px từ nội dung đến hàng nút, cho xuống hàng. Thông báo trong panel chỉ rõ cấu hình provider đang có trên desktop. Gate E: trước sửa Chromium báo gap normal và thất bại. Sau sửa lint, build, Jest 191/191 và Chromium 10/10 PASS. Localhost phục vụ stylesheet mới. Git báo LF/CRLF, Chromium báo NO_COLOR/FORCE_COLOR. Provider web và OAuth là đề xuất kiến trúc theo yêu cầu, chưa triển khai.

## 2026-12-09 — Trợ lý web API key và rà UI

Gate A: đọc General Spec, Git status, ADR 0005, Feature 037, DESIGN.md và các luồng E2E. Gate B: ghi Feature 039. Gate C: chọn Groq với khóa chủ ứng dụng cấp ngoài repo, endpoint cố định, quota SQLite theo ngày, xác thực tài khoản và gửi câu hỏi riêng. Tham chiếu Groq Security Onboarding và OWASP Secrets Management. Luồng audit gồm mọi màn hình web, tình huống lỗi và kiểm tra desktop/mobile.

Gate D: thêm backend/web/assistant.mjs, route do phiên xác thực, hạn mức theo SQLite và status không chứa key. UI chọn Groq chủ động, giữ câu hỏi khi lỗi. Docs hướng dẫn secret manager và ghi audit theo màn hình. Rà giao diện sửa lịch sử trống, hủy hồ sơ, lỗi nhập tên chiến dịch, trạng thái chiến dịch, phản hồi khi lưu lịch thất bại, nút đăng xuất, focus điều hướng mobile và khoảng cách kho. 
Gate E: lint/build PASS, Jest 46 suites/192 PASS, Node API 2/2 PASS (assistant.mjs line coverage 98,33%), Chromium production 15/15 PASS. Kiểm tra ảnh menu và chín màn tại 360/1.000 px, đo overflow ở 360/800/1.000 px và xem ảnh kho sau chỉnh. CSV preview/xác nhận PASS. git diff --check PASS với cảnh báo LF/CRLF, Chromium cảnh báo NO_COLOR/FORCE_COLOR. Bản demo localhost đang phục vụ bản mới. Chưa gọi Groq thật do chưa cấp khóa trong lần kiểm tra. Chưa kiểm tra XLSX hoặc nhánh desktop-only đầu cuối. Xem docs/web-ui-audit-2026-12-09.md.

## 2026-12-09 — Mở rộng nhà cung cấp AI và rà luồng sử dụng

Gate A: đọc General Spec, Git status, ADR 0005, Feature 039, UI Trợ lý/Cài đặt và hợp đồng API chính thức. Gate B: cập nhật EARS cho nhiều provider. Gate C: giữ key do máy chủ quản lý; endpoint và model cố định, quota dùng chung; UI trạng thái cấu hình và nút đi thẳng đến Trợ lý. Xác minh bằng transport giả lập tương ứng và Chromium desktop/mobile.

Gate C bổ sung: backup CSS trước khi sửa panel tại C:\Users\datqu\AppData\Local\Temp\workoutsmart-ai-providers-7d24842a-4c08-406d-ad20-644cd3340b76. Sửa vùng cuộn để thông báo lỗi không đẩy ô Gửi khỏi khung khi có thêm bộ chọn nhà cung cấp.

Gate D: backend thêm OpenAI, Google Gemini và OpenRouter vào danh sách provider cố định, giữ kiểm tra phiên và quota chung; Cài đặt hiển thị trạng thái, mở Trợ lý trực tiếp. Panel nêu bên nhận, giữ câu hỏi khi đổi dịch vụ, hiển thị nguồn, sửa vùng cuộn và cân cấp tiêu đề Cài đặt. Cập nhật docs/web-multi-user.md và báo cáo UI.
Gate E: build/lint PASS, Jest 192/192, API 2/2 bao phủ định tuyến và định dạng cả bốn dịch vụ với transport giả lập (assistant.mjs 99% dòng); Chromium production 16/16. Đã xem ảnh Cài đặt và Trợ lý ở 390/1280 px. Demo localhost phục vụ bản build mới. git diff --check PASS với cảnh báo LF/CRLF; Playwright cảnh báo NO_COLOR/FORCE_COLOR. Chờ chủ ứng dụng cấp khóa từ kho bí mật để thử phản hồi thật.

## 2026-12-09 — Làm rõ dữ liệu trên nhiều thiết bị

Gate A: đọc Git status, General Spec, ADR 0003/0005, Feature 038 và SyncSettings. Màn web giữ thông báo fallback OneDrive dù dữ liệu tài khoản tải từ máy chủ. Gate B–C: cập nhật Feature 038, thay nội dung web bằng cách mở cùng địa chỉ và tải lại; kiểm tra mô tả và luồng hai trình duyệt.

Gate D: đổi nội dung Cài đặt web thành Dữ liệu trên nhiều thiết bị, mô tả cùng địa chỉ/cùng tài khoản và tải lại trang. Cập nhật mô tả điều hướng, test unit và Chromium.
Gate E: build/lint PASS; Jest 192/192, Chromium 16/16 gồm luồng đăng nhập từ phiên thứ hai và Cài đặt ở desktop/mobile. Đã xem ảnh Cài đặt 390 px và xác nhận localhost phục vụ nội dung mới. git diff --check PASS với cảnh báo chuyển LF/CRLF; Chromium cảnh báo NO_COLOR/FORCE_COLOR. Không có blocker.

## 2026-12-09 — Nhập CSV vào Kho bài tập

Gate A: đọc Git status, General Spec, ADR 0005 và Feature 022; so sánh parser Dữ liệu thực phẩm và luồng lưu Kho bài tập. Gate B: FR-022-023–025. Gate C: chọn nhập danh mục bài tùy chỉnh, mẫu bốn cột, xem trước và xác nhận, tái sử dụng parser theo dòng và validation của bài tập, một lần ghi schedule. Bước tiếp triển khai và kiểm thử lặp, lỗi, tải lại.

Gate D: thêm ExerciseCsvImport, mẫu public mau-kho-bai-tap.csv, previewExerciseCsv và parser dòng dùng lại cho nhập thực phẩm. Thêm bài vào schedule một lần; giữ preview khi bị từ chối. Đổi nút tệp sang nhãn tiếng Việt sau khi kiểm tra ảnh mobile.
Gate E: lint/build PASS, Jest 197/197, Chromium production 17/17. Parser 100% dòng, UI CSV 95,65% dòng. Kiểm tra file trùng, lỗi kiểu đo, xác nhận, thử lại khi lưu bị từ chối và tải lại. Đã xem ảnh 390 px, xác nhận demo phục vụ bản mới và tải được mẫu. git diff --check PASS với cảnh báo LF/CRLF; Chromium cảnh báo NO_COLOR/FORCE_COLOR. Không có blocker.

## 2026-12-09 — CSV lịch tuần

Gate A: đọc Git status, General Spec, Feature 022, ADR 0002, parser và form CSV Kho bài tập. Gate B: FR-022-026–028. Gate C: nhập thêm vào mẫu lịch tuần bằng tên bài đã có, bỏ qua bài trùng cùng ngày, giây cho thời lượng/nghỉ, tái sử dụng CSV picker và các hàm thêm/chỉnh bài. Mẫu dùng tên tương ứng tệp Kho bài tập.

Gate D: thêm weeklyScheduleCsv, mẫu mau-lich-tap-tuan.csv, và tái sử dụng UI xem trước/ghi schedule. Giới hạn và báo số dòng theo Feature 022; bỏ qua tên chưa có hoặc bài đã có cùng thứ. Sau khi xem ảnh 390 px, chỉnh khu vực cuộn ngang cho tiêu đề và chỉ tiêu dễ đọc. Lượt đầu build/Jest phát hiện fixture unit truyền đối tượng thay vì ID cho addExerciseToDay; đã sửa fixture và chạy lại.

Gate E: lint, build, Jest 200/200 và Chromium production 18/18 PASS. Parser lịch tuần và helper CSV đạt 100% line coverage. Đã đọc mẫu từ bản production, kiểm tra xem trước, bỏ trùng, xác nhận, mục tiêu nghỉ/thời lượng sau reload và cuộn bảng ở 390 px. Ảnh mobile đã xem lại; demo localhost phục vụ bản mới và file mẫu HTTP 200. git diff --check PASS, cảnh báo LF/CRLF và NO_COLOR/FORCE_COLOR. Không có blocker.

## 2026-12-09 — Tệp CSV mẫu cho dinh dưỡng

Gate A: đọc Git status, General Spec, ADR 0005, Feature 025 và FoodImportPanel. Gate B: FR-025-UI-036. Gate C: tệp UTF-8 BOM, đúng sáu cột, dữ liệu minh họa; kiểm tra tải và nạp lại bằng luồng Chromium hiện có.

Gate D: thêm mau-du-lieu-thuc-pham.csv, nút tải cạnh Chọn file và hướng dẫn thay dòng minh họa. Dùng đúng header parser hiện có.
Gate E: build/lint PASS, Jest 200/200, Chromium production 18/18; kịch bản 390 px tải tệp thật, mở lại đúng bản tải, xem trước và xác nhận. Xác minh BOM EF-BB-BF, demo chạy bản mới và tệp tải đúng header. git diff --check PASS, cảnh báo LF/CRLF và NO_COLOR/FORCE_COLOR. Không có blocker.

## 2026-12-09 — Lịch sử dinh dưỡng trong Thống kê

Gate A: đọc Git status, General Spec, Feature 025/027, ADR 0005, tuyến Thống kê/Lịch sử tập và nguồn lưu Thực đơn. Trang Thống kê đang đọc cả lịch sử tập và kho nhật ký dinh dưỡng cũ. General Spec loại đồng bộ wearable khỏi phạm vi hiện tại.
Gate B: thêm FR-027-016–018 vào Feature 027.
Gate C: tách trang Thống kê thành lịch sử dinh dưỡng, đọc tổng theo ngày từ Feature 025 và dùng nhật ký cũ theo ngày khi thiếu ghi nhận hiệu lực. Giữ luồng lịch sử tập riêng. Bước tiếp: triển khai và kiểm thử khoảng ngày, bữa đã ghi, hoàn tác và dữ liệu cũ.

Gate D: cập nhật StatisticsWorkspace, điều hướng và các bài kiểm tra Jest/Chromium. Trước sửa, hai kiểm thử Chromium mới thất bại đúng tại tiêu đề và danh sách dinh dưỡng, 16 kịch bản còn lại qua. Sau sửa, dữ liệu mới ưu tiên theo ngày, bỏ dự kiến và hoàn tác, xử lý riêng món đã ăn có tổng 0 và khoảng ngày không hợp lệ. Bước tiếp: chạy build/lint, Jest với coverage và Chromium.

Gate E: `npm.cmd run build`, `npm.cmd run lint`, Jest 202/202 và Playwright Chromium production 18/18 PASS. StatisticsWorkspace đạt 100% line/branch coverage. Jest lượt đầu phát hiện assertion còn dùng nhãn “Sức khỏe”, đã cập nhật theo nhãn “Dinh dưỡng” và chạy lại. Chromium kiểm tra chọn ngày, hoàn tác về trạng thái trống, 130 kcal hiển thị sau tải lại, lịch sử tập riêng và bố cục mobile. Demo cổng 8080 trả HTTP 200 cho trang và bundle mới. `git diff --check` PASS; có cảnh báo LF/CRLF, NO_COLOR/FORCE_COLOR và React act ở bài kiểm thử CommunityFeedPage. Không có blocker cho bản web.

## 2026-12-12 — Dọn file thừa workspace

Gate A: đọc Git status, nhật ký (mục 43 và bản ghi 2026-12-08 về dọn workspace), kiểm kê dung lượng và tham chiếu bằng grep. Ổ D: còn 384 GB trống; không có process Cargo/Tauri/server demo nào đang chạy. Không đọc `.env`, `.env.docker`, `*.secret`, `credentials/*`.

Gate B–C: chỉ xóa item không còn chức năng: log runtime, output test tái tạo được, backup pre-edit của việc đã hoàn tất và kiểm chứng, ảnh/CSV mồ côi không còn code hoặc spec sống nào dẫn tới. Giữ nguyên source, spec, 16 file tracked đang sửa đổi, toolchain, build cache và bản giao.

Gate D: đã xóa `backend-run.log` (output lỗi của `start-backend.bat` V1), `web/debug.log` (log GPU Chromium), `web/test-results/`, `web/coverage/`, thư mục rỗng `web/artifacts/`, 8 thư mục `backup-feature025-*` ở gốc, toàn bộ `docs/backups/` (25 thư mục và 4 bản chụp nhật ký), `artifacts/nutrition-ui-audit-2026-11-23/` (13 ảnh) và `artifacts/nutrition-import-sample.csv`; tổng khoảng 10,6 MB.

Đã giữ: `artifacts/WorkoutSmartApp_2.5.3_x64-setup.exe`, ZIP thương mại và 2 sidecar; 3 ảnh `artifacts/ui-redesign-*.png` vì là Gate E evidence được `specs/036-premium-desktop-ui/review.md` dẫn tới; `web/dist/` vì `backend/web/start.mjs` phục vụ trực tiếp; `web/node_modules/`; `web/src-tauri/target/` (khoảng 18,4 GB: debug 13,03; release 2,81; llvm-cov-target 2,54); `.toolchains/` (2,24 GB, `cargo` không có trong PATH); `.env.docker`; các file V1 đã tracked (`start-backend.bat`, `start-frontend.bat`, `RUN_COMMANDS.txt`).

Gate E: `git status --short` không còn các mục đã xóa và 16 file tracked đang sửa đổi không đổi. `npm.cmd run lint` PASS; Jest 49 suite/202 test PASS; `npm.cmd run build` PASS 111 module, SHA-256 11 file trong `web/dist/` trùng trước build; SHA-256 installer/ZIP 2.5.3 khớp sidecar. Không chạy Playwright hay Cargo vì không sửa source/config. Blocker 0; không commit/push/deploy.

Khôi phục: các mục đã xóa không đưa vào thùng rác và không có trong Git vì đều chưa tracked. Log/test output tự tái tạo khi chạy lại lệnh tương ứng; backup pre-edit là bản cũ đã được bản hiện hành trong worktree thay thế. Tham chiếu backup ở mục 64–95 và dòng backup của `specs/036-premium-desktop-ui/review.md` giờ trỏ tới vị trí không còn, cùng trạng thái với `docs/backups/gate-b-2026-11-21/` sau mục 43.

Bước tiếp (chờ User quyết): xóa `web/src-tauri/target/` để giải phóng khoảng 18,4 GB với chi phí build lại toàn bộ Rust; thêm `web/test-results/` vào `.gitignore` để output Playwright không hiện lại trong Git status.

## 2026-12-12 — Rà soát dự án

Gate A: đọc Git status, ADR 0005, Feature 038/039, constitution, General Spec, `backend/web`, `docs/web-multi-user.md` và `AGENTS.md`; quét pattern khóa API trong file tracked và source V2. Không đọc `.env`, `.env.docker`, `*.secret`, `credentials/*`.

Gate E (chỉ kiểm chứng, không sửa source): `npm.cmd run lint` PASS; Jest 49 suite/202 test PASS, line coverage 85,15% (statement 78,29%, branch 69,18%); `npm.cmd run build` PASS 111 module; Playwright Chromium production 18/18 PASS; `npm.cmd run test:accounts` 2/2 và `test:commercial` 3/3 PASS; `npm.cmd audit --omit=dev` 0 lỗ hổng; Cargo test qua toolchain `.toolchains` (`--locked --offline`) 139 PASS, 0 fail, 2 ignored; `git diff --check` PASS. `cargo fmt --check` FAIL tại `web/src-tauri/src/feature025/planner.rs` (3 đoạn canh dòng). Chưa chạy `tauri build`, clippy và provider AI thật. Output Playwright sinh lại ở `web/test-results/` đã xóa sau khi PASS.

Finding chờ User quyết, chưa sửa:

1. Commit cuối là `a5f04fa` ngày 2026-08-20; 373 file chưa tracked chứa toàn bộ V2 nên chưa có gì được đẩy lên `origin`. `.gitignore` chưa chặn `.env.docker` và `artifacts/`, nên `git add -A` sẽ stage cả hai.
2. `backend/web/accounts.mjs` giới hạn 24 lượt đăng nhập/đăng ký mỗi phút theo `req.socket.remoteAddress`; sau reverse proxy theo `docs/web-multi-user.md` mọi người dùng chung một bucket và lượt thành công cũng tính.
3. `cargo fmt --check` FAIL như trên.
4. `AGENTS.md` v2.1.0 còn ghi "không login" và "không thêm auth", trong khi constitution và General Spec đã có amendment cho ADR 0005.
5. Schema SQLite web khai báo inline bằng `CREATE TABLE IF NOT EXISTS`, chưa có `user_version`/migration.
6. Hardening trước khi bán: scrypt dùng cost mặc định của Node; `backend/web/start.mjs` chưa đặt CSP/HSTS; body được đọc và parse trước khi xác thực phiên; `package.json` thiếu `engines.node` dù tài liệu yêu cầu Node 26.
7. Code frontend V1 không còn được import từ entrypoint (`web/src/pages`, `services`, `context`, `components/AppShell.tsx`) vẫn được biên dịch và test, kéo theo `axios`, `react-router-dom`, `@dnd-kit/*`; `components/Modal` vẫn được V2 dùng. Thiếu README; `RUN_COMMANDS.txt`, `start-backend.bat` là V1 và `start-backend.bat` chứa JWT dev secret đã tracked.

Blocker 0 cho việc rà soát; không commit/push/deploy.

## 2026-12-12 — Sửa vấn đề 1–2 sau rà soát

Vấn đề 1 — `.gitignore`: chặn `.env.*` (giữ `!.env.example`), `artifacts/*.exe`, `artifacts/*.zip`, `web/test-results/` và `*.log`. Gate E: `git check-ignore -v` khớp `.env.docker`, installer và ZIP; `backend/.env.example` không bị chặn; `git add -A --dry-run` chỉ còn thấy checksum và ảnh evidence trong `artifacts/`. Chưa commit theo quy tắc §8, chờ User yêu cầu.

Vấn đề 2 — giới hạn đăng nhập sau reverse proxy. Gate B: EARS trong `specs/038-multi-user-web/spec.md`; cập nhật `docs/web-multi-user.md` với `WORKOUTSMART_TRUST_PROXY=1`. Gate C: chỉ đọc mục cuối của `X-Forwarded-For` khi vận hành khai báo tin proxy; thiếu hoặc không phải IP thì dùng địa chỉ kết nối trực tiếp; cảnh báo lúc khởi động khi chạy HTTPS mà chưa bật. Gate D: `backend/web/accounts.mjs`, `runtime.mjs`, `start.mjs`, `accounts.test.mjs`; test hồi quy FAIL trước sửa tại `429 !== 401` (client thứ hai bị chặn cùng bucket) rồi PASS sau sửa. Gate E: `npm.cmd run test:accounts` 3/3 PASS.

## 2026-12-12 — Sửa vấn đề 3–6 sau rà soát

Vấn đề 3 — `cargo fmt`. Backup `web/src-tauri/src/feature025/planner.rs` (252 dòng) vào `%TEMP%/workoutsmart-fixes-2026-12-12/planner.rs.before-fmt`, SHA-256 trùng. Gate E: `cargo fmt --check` PASS; Cargo test 139 PASS, 0 fail, 2 ignored.

Vấn đề 4 — `AGENTS.md` v2.2.0: §1 nêu hai runtime (desktop local-first và web nhiều tài khoản theo ADR 0005); §4 chỉ cấm hình thức đăng nhập ngoài ADR 0005/Feature 038 và vẫn cấm social/admin/payment/wearable/live coaching; §6 tách quyết định desktop/web; §3 nêu vị trí migration web.

Vấn đề 5 — migration có version cho database web. Gate B: EARS trong `specs/038-multi-user-web/spec.md`. Gate D: `backend/web/migrations/0001_accounts.sql`, `0002_assistant_usage.sql` (schema gốc, `IF NOT EXISTS` để database cũ mở được) và runner `backend/web/migrations.mjs` ghi `PRAGMA user_version`, mỗi migration một transaction, từ chối số thứ tự gián đoạn, tên file sai và database mới hơn mã nguồn; bỏ DDL inline trong `accounts.mjs`/`assistant.mjs`. Gate E: `migrations.test.mjs` 4/4 PASS gồm database do server 2.5.3 tạo (tài khoản, phiên, dữ liệu còn nguyên), migration lỗi được hoàn tác và chạy lại được.

Vấn đề 6 — hardening. scrypt N=2^17, r=8, p=1; hash lưu dạng `scrypt$N$r$p$hex`; hash trần của 2.5.3 vẫn xác thực và được băm lại ở lần đăng nhập thành công sau; email chưa đăng ký cũng suy dẫn bằng cost hiện tại; hash sai định dạng trả 401 thay vì 500. Phiên được kiểm tra trước khi đọc body. `start.mjs` gửi Content-Security-Policy cùng origin và Strict-Transport-Security khi `WORKOUTSMART_HTTPS=1`. `engines.node >=26`. Thêm `backend/web/server.test.mjs`, `web/e2e/security.spec.ts`, `web/scripts/run-e2e-production.mjs` và script `test:e2e:production`; `loginLimit` (mặc định 24) là seam để test giới hạn không phải suy dẫn scrypt 76 lần. Lượt đầu thất bại do ba lỗi của agent: `token` ra khỏi phạm vi ở nhánh logout, `account.hash` khi tài khoản không tồn tại gây 500, và parser cổng trong test không bỏ mã màu ANSI; đã sửa và chạy lại. Gate E: build/lint PASS; Node test 11/11 PASS; Chromium trên server production thật 19/19 PASS, không có vi phạm CSP.

## 2026-12-12 — Sửa vấn đề 7 và kiểm chứng cuối

Vấn đề 7 — nợ V1. Gate A: script phân tích đồ thị import từ `web/src/main.tsx` cho 41 module tới được và 66 module không tới được. Gate B: ghi chú trong `specs/V2-feature-lifecycle.md`. Gate C: chỉ gỡ nhóm V1 đã tracked (58 module và 12 file test trong `web/src/pages`, `services`, `context` cùng 7 component V1); giữ `components/Modal.tsx` vì V2 còn dùng. Tám module V2 thời đầu không còn tới được (`desktop/pantryStore.ts`, `domain/pantry.ts`, `domain/statistics.ts`, `domain/sync.ts`, `features/assistant/AssistantWorkspace.tsx`, `features/nutrition/FoodSettings.tsx`, `features/nutrition/NutritionWorkspace.tsx`, `features/pantry/PantryWorkspace.tsx`) chưa gỡ vì chưa tracked và nằm ngoài phát biểu ban đầu, chờ User quyết. Backup 70 file vào `%TEMP%/workoutsmart-fixes-2026-12-12/web-v1-frontend/` (khớp `diff -rq`), gồm cả sửa đổi chưa commit của `pages/training/WorkoutSession.tsx`. Gate D: gỡ 5 dependency chỉ V1 dùng (`axios`, `react-router-dom`, `@dnd-kit/*`); thêm `README.md`; xóa `RUN_COMMANDS.txt` và `start-backend.bat` (V1, chứa JWT dev secret); giữ `start-frontend.bat`. Gate E: bundle production giữ nguyên SHA-256 (`index-D-7wFERj.js`, `index-CI6lTuFJ.css`) sau khi gỡ; lint PASS; Jest 37 suite/158 test PASS, line coverage 91,52% (statement 82,03%, branch 72,07%); Node test 11/11; commercial 3/3; Chromium dev server 19/19 và production server 19/19 PASS; `npm audit --omit=dev` 0 lỗ hổng; `cargo fmt --check` PASS; `git diff --check` PASS.

Lưu ý: hai lượt Jest với coverage ngay sau khi xóa nhiều file và thay `node_modules` bị quá thời hạn 5 giây ở các suite nặng do tải máy; chạy lại khi máy rảnh PASS trong 7,9 giây và `--runInBand` PASS trong 14,9 giây. Không đổi cấu hình Jest.

Trạng thái Git: 15 file tracked đang sửa, 72 file tracked bị xóa, toàn bộ V2 vẫn chưa commit theo quy tắc §8, chờ User yêu cầu.

## 2026-12-12 — Gỡ bản web-first đã thay thế và commit V2

Quyết định của User: gỡ các module không còn giá trị nghiệp vụ cho web, sau đó commit. Gate A: đối chiếu đồ thị import, spec 024–028 và mã nguồn đang chạy. Gate B: ghi chú trong `specs/V2-feature-lifecycle.md`. Gate C: bảy module và năm file test bị gỡ vì không còn màn hình nào render và đã có bản thay thế đang chạy (`nutrition025/*`, `AssistantPanel`, Rust sync). `domain/statistics.ts` được giữ: đó là bản triển khai duy nhất còn lại của FR-027-001 đến 015 (streak, PR, 1RM Epley, tổng hợp theo khoảng) và hiện không có giao diện nào dùng, vì trang Thống kê chỉ còn lịch sử dinh dưỡng theo FR-027-016 và trang Lịch sử chỉ in tổng khối lượng từng buổi, trong khi General Spec vẫn liệt kê weight/volume/PR/adherence/streak trong phạm vi. Chờ User xác nhận cần trang thống kê tập luyện hay retire FR-027-001 đến 015. Backup 12 file vào `%TEMP%/workoutsmart-fixes-2026-12-12/web-v2-superseded/`. Gate E: 41 module tới được, không còn import gãy; lint PASS; Jest 32 suite/144 test PASS, line coverage 92,39%; bundle production giữ nguyên SHA-256; Chromium dev server 19/19 PASS.

Git: `.git/config` cục bộ của repo lưu `user.name` và `user.email` bị lỗi escape (`\Trần Quang Đạt"`, `\datquangtran05@gmail.com\`), khác lịch sử hiện có. Các commit dùng danh tính của lịch sử truyền qua `git -c`; cấu hình chưa được sửa, chờ User quyết. Theo yêu cầu của User, commit trên `feature/intelligent-pt-nutrition`: `769e356` chore Ignore secrets, release binaries and logs; `cc2c734` feat Add Node web account API; `bcae5e0` feat Build V2 app for desktop and web (257 file, gồm gỡ 72 file V1 để commit tự nhất quán); commit tài liệu/spec/nhatky tạo ngay sau mục này. Không push, không merge.

## 2026-12-12 — Gỡ exercises-dataset

Theo yêu cầu của User, xóa `exercises-dataset/`: repo Git lồng (gitlink `160000` tại commit `7455efa` của `https://github.com/hasaneyldrm/exercises-dataset`, không có `.gitmodules`), khoảng 300 MB và 3.250 file. Trước khi xóa: grep không thấy code, script hay cấu hình V2 nào tham chiếu; repo lồng không có sửa đổi cục bộ. Backend V1 (`ExerciseDataSeeder`, `WebConfig`, `application.yml`) và tài liệu/spec V1 vẫn trỏ tới đường dẫn này nhưng V1 không còn chạy. Gate E sau xóa: `npm.cmd run build` và Jest 32 suite/144 test PASS. Khôi phục nếu cần: clone lại nguồn công khai và checkout `7455efa`. Git: thay đổi xóa gitlink chưa commit, chờ User yêu cầu.

## 2026-12-12 — Trang Thống kê tập luyện (Feature 027)

Quyết định của User: commit việc gỡ dataset (`e436479`), sửa `.git/config` và làm trang thống kê tập luyện thay vì retire FR-027-001 đến 015. `.git/config` cục bộ được đặt lại thành `Trần Quang Đạt <datquangtran05@gmail.com>` cho khớp lịch sử.

Gate A: đọc Feature 027, `domain/statistics.ts`, store dữ liệu, khung điều hướng và CSS có sẵn. Phát hiện không có giao diện nào còn hiển thị số liệu tập luyện ngoài tổng khối lượng từng buổi trong Lịch sử. Gate B: FR-027-019 đến 021 và câu nối trong FR-027-016 tại `specs/027-personal-statistics/spec.md`. Gate C: mục điều hướng mới “Thống kê tập” trong nhóm Luyện tập, tái dùng toàn bộ luật trong `domain/statistics.ts` và class CSS của trang thống kê cũ; tách bộ chọn khoảng ngày dùng chung cho hai trang; cân nặng gộp từ `nutrition.v1.metrics` và `profile-history.v1`. Gate D: `features/statistics/{WorkoutStatistics.tsx,StatisticsRange.tsx,range.ts}`, `StatisticsWorkspace.tsx` dùng bộ chọn chung, `domain/statistics.ts` thêm `weightHistory` và `startedSessions` (backup tại `%TEMP%/workoutsmart-fixes-2026-12-12/statistics.ts.before-workout-stats`), `desktop/profile.ts` thêm `loadProfileHistory`, `WorkspaceChrome.tsx`, `WorkoutWorkspace.tsx`; test Jest cho domain, range, component và điều hướng; `web/e2e/workout-statistics.spec.ts`. Gate E: lint/build PASS; Jest 34 suite/154 test PASS, line coverage 92,51%, các module mới đạt 97–100% dòng; Chromium dev server 21/21 và production server 21/21 PASS, gồm axe, không tràn ngang ở 360 px khi có dữ liệu và giữ kết quả sau khi tải lại. Lượt đầu E2E thất bại do assertion `toHaveText` của agent thay vì `toContainText`; đã sửa.

Giới hạn: trên desktop, lịch sử hồ sơ lưu native trong Rust chưa có lệnh đọc lại nên phần cân nặng chỉ dùng `nutrition.v1.metrics`; cần thêm lệnh `list_profile_history` nếu muốn đầy đủ. Model không đọc được ảnh nên chưa soát giao diện bằng mắt; ảnh chụp nằm trong `web/test-results/` (thư mục được Git bỏ qua). Thay đổi của feature chưa commit, chờ User yêu cầu.

## 2026-12-12 — Gỡ script ở gốc dự án

Theo yêu cầu của User, xóa `start-frontend.bat` (V1, chạy `npm.cmd run dev`) và `bootstrap-tauri-local.ps1` (tải toolchain Rust project-local). Cả hai đã được Git theo dõi nên khôi phục được từ lịch sử; grep không thấy lệnh build hay test nào gọi tới. Tài liệu V1 (`docs/SELF_HOSTING.md`, `specs/016-workout-execution-mode/quickstart.md`, `infra/ws-frontend-task.xml`) và ghi chú lịch sử trong nhật ký vẫn nhắc tới hai file này. `README.md` bỏ hướng dẫn dùng script và nêu thẳng các lệnh cargo với toolchain trong `.toolchains/`. Hệ quả: không còn script tự tải lại toolchain; máy này vẫn có `.toolchains/` đầy đủ, máy khác phải tự cài Rust. Chưa commit, chờ User yêu cầu.

## 2026-12-12 — Thêm start.bat

Theo yêu cầu của User, thêm `start.bat` ở gốc dự án cho bản web V2: vào `web/`, kiểm tra Node.js, chạy `npm.cmd ci` nếu thiếu `node_modules`, `npm.cmd run build`, kiểm cổng bằng `netstat`/`findstr` (cổng bận thì chỉ báo và mở trình duyệt), chạy `npm.cmd start` ở tiền cảnh và mở trình duyệt sau 2 giây qua PowerShell ẩn. `PORT` và `WORKOUTSMART_NO_BROWSER` là biến tùy chọn; nội dung ASCII, xuống dòng CRLF. `README.md` ghi cách dùng. Gate E: (A) kiểm trích dẫn của dòng mở trình duyệt bằng bản sao in chữ thay vì mở trình duyệt; (B) chạy file thật trên cổng 8099 với `WORKOUTSMART_NO_BROWSER=1`: HTTP 200 sau 7 giây, API 401, tiêu đề bảo mật có mặt, tắt cây tiến trình bằng `taskkill /T` và không còn listener; (C) cổng bận: báo đúng và không khởi động thêm. Chưa kiểm bước mở trình duyệt thật để không bật tab trên máy User. Chưa commit.

## 2026-12-12 — Commit theo yêu cầu của User

`0a66612` feat Add workout statistics page (16 file); `06168da` chore Remove root launcher and bootstrap scripts (kèm phần README tương ứng); `a7c37eb` chore Add start.bat launcher (kèm `.gitattributes` giữ CRLF cho `*.bat` và ba mục nhật ký ở trên). Các câu “chưa commit” trong ba mục trên được thay thế bằng các commit này. Tác giả đúng là `Trần Quang Đạt <datquangtran05@gmail.com>` sau khi sửa `.git/config`. Không push, không merge.

## 2026-12-12 — Khóa AI do người dùng cấp trên web

Quyết định của User: trên web cho nhập khóa API và lưu trong `localStorage`, thay quy tắc cũ “khóa phải ở máy chủ”. Gate B: Feature 039 ghi lại (khóa của người dùng lưu trong `localStorage` theo tài khoản, gửi kèm yêu cầu và ưu tiên trước khóa máy chủ; máy chủ không ghi khóa vào SQLite, log, phản hồi; từ chối khóa ngoài 8 đến 512 ký tự ASCII in được không có khoảng trắng); constitution lên 4.1.0 với amendment kèm impact report; `AGENTS.md` §5 và `docs/web-multi-user.md` cập nhật. Gate C: module `web/src/account/aiKeys.ts` lưu theo `workoutsmart.web.ai-key.v1:<email>:<providerId>`; server chỉ nhận khóa trong body của yêu cầu assistant. Gate D: `backend/web/{assistant,accounts}.mjs`; `web/src/account/{aiKeys,storage}.ts`; `LlmProviderSettings.tsx` có ô nhập chỉ-ghi và nút xóa khóa trên nhánh web; `AssistantPanel.tsx` dùng `useSyncExternalStore` để cập nhật ngay khi khóa đổi; `web-ai-settings.css`; test Node, Jest và `web/e2e/web-ai-keys.spec.ts`. Lượt đầu TypeScript bắt bốn lỗi trong test do agent (`attachAccount` chưa nhận `undefined`, helper thiếu `within`) và một test thất bại vì `askWebAssistant` ném lỗi đồng bộ; đã sửa. Gate E: lint/build PASS; Node test 12/12; Jest 35 suite/161 test PASS, line coverage 93,16%, không còn cảnh báo act; Chromium dev server 22/22 và production server 22/22 PASS. Rủi ro đã ghi trong impact report: khóa ở dạng plaintext trong trình duyệt, cần HTTPS ngoài máy cục bộ, không đồng bộ sang thiết bị khác. Server đang chạy trên máy User vẫn là tiến trình cũ, cần khởi động lại để có tính năng. Chưa commit.

## 2026-12-12 — Giới hạn nhập thực phẩm lên 10.000 dòng

Yêu cầu của User: nâng giới hạn dòng của file nhập thực phẩm từ 5.000 lên 10.000. Gate A: giới hạn nằm ở hai chỗ trong `web/src/domain/feature025/foodImport.ts`: `input.slice(headerIndex + 1, headerIndex + 5001)` cắt đầu vào nên các dòng sau không được parse, và một thông báo ở cuối; thông báo chỉ là cảnh báo, nút nhập không bị chặn; spec không nêu con số. Gate B: FR-025-UI-037, Feature 025 lên 2.5.9. Gate D: gom hai con số về hằng `maxRows = 10_000`; thêm test biên trong `foodImport.test.ts`. Test mới bắt được chỗ cắt thứ hai ngay ở lượt đầu, khi mới sửa thông báo thì vẫn còn 5.000 dòng. Gate E: lint/build PASS; Jest 35 suite/162 test PASS; Chromium dev server 22/22 và production server 22/22 PASS. Đo trên máy này bằng micro-benchmark, không gồm mạng và server: bản web lưu từng dòng bằng cách ghi lại cả danh sách, nên nhập 10.000 dòng gửi khoảng 17,1 GiB và riêng stringify/parse ở trình duyệt mất khoảng 87 giây; bản desktop ghi từng dòng native nên nhanh. Chưa tối ưu ghi theo lô, chờ User quyết. Chưa commit.

## 2026-12-28 — Xem thử AI thật và thao tác xóa bài

- Kiểm tra ban đầu cho thấy bản xem thử trả lời mô phỏng, kho chỉ có lưu trữ và lịch chưa có lệnh gỡ độc lập.
- Bổ sung tiêu chí trong Feature 011. Xóa khỏi kho giữ nguyên bài cũ trong lịch và lịch sử, cho hoàn tác hoặc khôi phục. Gỡ khỏi một ngày chỉ sửa lịch tuần.
- Bản xem thử chạy ở loopback, dùng client chung trong backend/web/assistant.mjs và khóa do người dùng cấp khi gửi. Bảng Kết nối AI trong chat dùng bộ nhớ tạm. Cài đặt web vẫn hỗ trợ khóa lưu trong trình duyệt. API tài khoản vẫn giữ giới hạn PostgreSQL.
- TypeScript --noEmit đạt. Jest 36 bộ, 171 bài đạt. Đã thử bằng Edge việc nhập khóa tạm, gửi lỗi và giữ câu hỏi, tạo/xóa/hoàn tác/khôi phục bài, gỡ riêng trên lịch. Đã gọi đường API thực với chuỗi thử không hợp lệ. Chưa kiểm chứng phản hồi thành công với khóa cá nhân, chờ người dùng tự nhập trong ứng dụng. Chưa đóng gói hoặc push.

## 2026-12-28 — Markdown, dữ liệu theo nhóm và xác nhận thay đổi trong chat

- Kiểm tra đường gọi cho thấy bản thử chỉ chuyển câu hỏi hiện tại cho LLM và hiển thị Markdown dưới dạng văn bản. Cập nhật Feature 039 cho bốn nhóm quyền mặc định tắt và xác nhận theo từng thay đổi.
- AssistantMarkdown dùng markdown-to-jsx, tắt HTML thô, ảnh ngoài và liên kết thực thi. CoachAccess, coachContext và coachEdit tạo bản tóm tắt có giới hạn, kiểm tra thao tác và hiển thị trước/sau. Lưu bằng các hàm nghiệp vụ của hồ sơ, lịch, kho và mục tiêu dinh dưỡng. Chỉnh hướng dẫn và giới hạn gói ngữ cảnh trên Node và Rust Sync.
- Đã kiểm tra TypeScript, lint phần trợ lý, rustfmt, bản web Vite và 176/176 bài Jest. Đã kiểm tra payload bốn dịch vụ bằng transport thử. Edge 1440 và 375 px với phản hồi kiểm thử xác nhận Markdown, hủy, lưu bốn nhóm và tải lại. Bản thử chạy trên 127.0.0.1:5178 dùng API thật với khóa nhập trong ứng dụng. Chưa dùng khóa của người dùng để thử tạo đề xuất. Không push, không đóng gói native.

## 2026-12-28 — Lập tuần, duyệt nhóm thay đổi và thêm dịch vụ AI

- Gate A và B — Cập nhật specs/039-web-ai/spec.md. Chọn thay mẫu lịch lặp lại từ thứ hai đến chủ nhật. Chỉ gửi các nhóm người dùng đã chọn. Khi lập tuần cần quyền lịch và kho, có thể bật hồ sơ. Chỉ ghi sau khi người dùng duyệt cả nhóm.
- Gate C — coachContext, coachEdit, AssistantPanel, CoachAccess và ChangeReview xử lý week và batch tối đa 40 thao tác. Kiểm tra dữ liệu trước khi lưu, so sánh lịch, mở cả tuần, giữ lại yêu cầu nếu đề xuất sai. Tách hàm dựng tài liệu trong profile, scheduleStore, meal025 để ghi chung qua writeItems rồi cập nhật Workspace.
- Gate C — customAI, ConnectProvider, CustomProviderFields, storage, directAI, backend/web và clients/src-tauri/src/ai.rs hỗ trợ dịch vụ Chat Completions dùng Bearer qua HTTPS, khóa riêng trong bộ nhớ. Nhập URL hoặc tệp JSON OpenAPI 3 có máy chủ và POST tương thích. Backend web kiểm tra IPv4, dùng đúng địa chỉ đã xác minh, không chuyển hướng hoặc dùng khóa máy chủ cho dịch vụ tùy chỉnh.
- Gate D — tsc --noEmit, ESLint phần thay đổi, rustfmt --check và git diff --check đạt. vite build vào thư mục kiểm tra ngoài repo đạt, còn cảnh báo chunk trên 500 kB. Jest --runInBand qua 185/185 bài trong 40 suite. Jest coverage nhóm 7 tệp tính năng đạt 95,01% dòng. node --experimental-test-coverage --test backend/web/custom-provider.test.mjs qua 5/5, custom-provider.mjs đạt 96,09% dòng. Đã thêm vào test:accounts. Chưa chạy tích hợp PostgreSQL và chưa biên dịch Rust.
- Gate E — Edge 375 và 1440 px với dữ liệu mẫu, khóa giả và phản hồi mô phỏng trong trang kiểm thử. Đã thử nhập OpenAPI, kiểm tra nhóm gửi, so sánh lịch, mở và thu gọn tuần, hủy, duyệt một lần cho lịch và cân nặng, tải lại để kiểm tra. Bản thử 127.0.0.1:5178/#connect dùng dịch vụ thật khi người dùng nhập khóa. Chưa xác nhận phản hồi thành công với khóa thật. Chờ duyệt, không push hoặc đóng gói.

## 2026-12-28 — SaaS và trang quản trị

- Gate A và B — Theo yêu cầu mới của chủ sản phẩm, thêm specs/040-saas-admin/spec.md, mở rộng 038/039 và ADR 0005. Kiểm tra trạng thái Git, giới hạn cũ, API, luồng web và Sync. Phân quyền máy chủ, PostgreSQL riêng để thử, giữ luồng tự quản cũ ngoài chế độ SaaS.

- Gate C — Thêm migration PostgreSQL 0003, saas.mjs, create-admin.mjs, API có kiểm tra vai trò, lưu khóa bằng AES-256-GCM gắn với dịch vụ và địa chỉ. Từ chối đổi đích ngầm khi chat. Tuần tự hóa cấp lượt trong PostgreSQL, khóa tài khoản thu hồi phiên. Compose bật SaaS theo mặc định. Tạo quản trị qua CLI riêng, không cấp quyền qua đăng ký. Thêm docs/saas-admin.md và hướng dẫn self-host.
- Gate D — Thêm web/src/admin, trang đăng nhập, kho 9 bài cho tài khoản mới, chọn AI tự động và xem hạn mức trong chat. Kiểm thử qua node --test backend/web/*.test.mjs với PostgreSQL 17 portable tách riêng đạt 20/20, độ phủ dòng của saas.mjs 97,95%. Kiểm tra khóa phiên, hạn mức đồng thời, quyền, đổi provider, khóa dịch vụ, các migration. Jest --runInBand đạt 189/189 bài trong 41 suite, hai thành phần quản trị đạt 92,51% dòng. tsc --noEmit và ESLint đạt, còn 3 cảnh báo cũ của SyncApp. Vite build xuất ngoài repo thành công, cảnh báo chunk lớn hơn 500 kB.
- Gate E — Kiểm tra Edge 1366 px và 375 px với hai phiên riêng, dịch vụ AI mô phỏng và PostgreSQL thật. Đã thử đặt model, gọi thử AI, đăng ký, chat, đổi hạn mức riêng và tổng, khóa, thu hồi phiên, mở khóa. Bản cục bộ cổng 5180 dùng khóa do chủ dịch vụ nhập, không nạp khóa thật trong kiểm thử. Kiểm tra HTTP 200 cho web và 401 cho API ẩn danh. Chưa thử model trả lời thật, chưa chạy Docker/VPS hay đóng gói APK/EXE. Chờ chủ sản phẩm duyệt bản cục bộ.

## 2026-12-28 — Bắt buộc hoàn tất hồ sơ

- Gate A và B — Tái hiện qua starterDocuments tạo hồ sơ chỉ có tên và mục tiêu, App mở workspace với mọi đối tượng và normalizeProfile bỏ qua trường thiếu. Cập nhật Feature 040, giữ giới hạn hiện có, bảo toàn dữ liệu cũ.

- Gate C — Bỏ tạo hồ sơ trống trong starterDocuments, chỉ giữ kho khởi đầu. App dùng quy tắc chung ở web/src/domain/profileRules.ts khi mở hồ sơ, tạo, sửa và lưu. Hiển thị 7 trường bắt buộc, báo lỗi cạnh từng trường, hỗ trợ dấu phẩy và dấu chấm. API kiểm tra hồ sơ trước khi ghi và trước khi thành viên SaaS gọi AI. Dockerfile sao chép module dùng chung. Rust validate kiểm tra trường thiếu khi lưu, không thay migration hoặc xóa hồ sơ cũ.
- Gate D — Node --test với PostgreSQL thử qua 20/20, kể cả gửi null qua API, không tăng phiên bản khi thất bại. Jest --runInBand qua 211/211. TypeScript và ESLint không lỗi, còn 3 cảnh báo cũ trong SyncApp. Vite build được, còn cảnh báo chunk trên 500 kB. Chưa biên dịch hoặc kiểm thử native.
- Gate E — Edge 1366 và 375 px trên schema riêng đã kiểm tra đăng ký, 7 trường trống, sai phạm vi, dấu phẩy, tải lại, bổ sung hồ sơ cũ thiếu cân nặng và giữ nguyên tên, chiều cao. Bản thử 127.0.0.1:5180 trả HTTP 200 với form mới, API 401 khi chưa đăng nhập. Không push, không đóng gói.

## Rà soát biểu mẫu thành viên và quản trị

- Gate A và B — Dùng AST TypeScript kiểm tra toàn bộ JSX có form, ô nhập, chọn, trường nhiều dòng hoặc prompt. Đối chiếu 22 thành phần với kiểm tra khi lưu, các đặc tả 011, 022, 023, 025, 040 và tạo Feature 041. Phát hiện ép ô trống thành 0, xử lý ngày rỗng và khối lượng chưa lưu, thông báo lỗi ngoài vùng nhìn, hạn mức và cấu hình AI chưa thống nhất.

- Gate C — Dùng ValidatedForm và fieldValidation cho các biểu mẫu. Kiểm tra trường bắt buộc, số thập phân, giới hạn, khóa, email, tệp, ngày và tổng macro. Tách dữ liệu đang sửa khỏi lượng thực phẩm đã lưu. Sửa quản lý hạn mức, model, thao tác xóa khóa và bảo vệ phiên bản cấu hình. Cập nhật web/scripts/test-offline.mjs theo hồ sơ bắt buộc.
- Gate D — Jest 220/220 trong 42 bộ. Coverage theo câu lệnh của bốn module mới đạt 90–100%. Node --test 20/20 trên PostgreSQL cục bộ tách schema. TypeScript, Vite và ESLint không lỗi. Còn 3 cảnh báo trong SyncApp và cảnh báo kích thước chunk.
- Gate E — Edge trên màn hình 1366 px và 375 px đã kiểm tra đăng ký, bổ sung hồ sơ cũ, chat với phản hồi mô phỏng, model trùng, hạn mức sai, lưu hạn mức, khóa và mở khóa thành viên. Kiểm thử offline qua tải lại, lưu, đồng bộ hai chiều và giải quyết xung đột với cầu nối Tauri mô phỏng. Bản thử 127.0.0.1:5180 trả nội dung mới và chặn API khi chưa đăng nhập. Người dùng yêu cầu push lên nhánh feature/intelligent-pt-nutrition để thử CI.

## 042 — Gói dịch vụ, RAG và payOS · 28/12/2026

- Gate A — Kiểm tra trạng thái Git sạch tại cd46bcb, General Spec, đặc tả 040, 041 và API hiện có. Mỗi tài khoản chỉ thấy một model, hạn mức theo ngày, chưa có quản lý gói và đối soát. Yêu cầu mới mở rộng quản trị và thanh toán.
- Gate B — Lập specs/042-ai-billing/spec.md, giữ chế độ tự quản, sao lưu mã dài ngoài repo. Thử cục bộ trước khi chủ ứng dụng quyết định phát hành.

- Gate C · 29/12/2026 — PostgreSQL 0004 và 0005, commerce, meter, payos, retrieval, saas và account API. Bổ sung chọn model theo gói, tra cứu văn bản, hạn mức và xác minh đơn. Admin và bảng giá React áp dụng ui-ux-pro-max tại c5bf3c9, thiết kế từ truy vấn fitness SaaS dashboard subscriptions, pricing-page-cta, focus modal và hướng dẫn React. Không cài phụ thuộc hệ thống. Chi tiết vận hành trong docs/workoutsmart-ai-billing.md.
- Gate D — Node --experimental-test-coverage --test backend/web/*.test.mjs qua 22/22 trên PostgreSQL thử. Kiểm tra webhook trùng, sai chữ ký, sai tiền, cấp quyền, hạn mức, RAG và quyền quản trị. Jest 225/225 trong 43 bộ. Coverage câu lệnh các module React mới từ 89%, dòng các module API mới từ 97%. tsc -b và Vite build đạt. ESLint không lỗi, 3 cảnh báo cũ của SyncApp. Vite cảnh báo kích thước chunk.
- Gate E — Edge dùng schema biệt lập, phản hồi AI giả lập. Kiểm tra cấu hình VILAO và URL khác, RAG tiếng Việt, mua và duyệt gói thử, đăng ký và khóa thành viên. Kiểm tra bố cục ở 375, 768, 1024, 1366 px và sửa độ tương phản tiêu đề. Nạp bản cục bộ cổng 5180, HTTP 200 và billing trả 401 khi chưa đăng nhập. Chưa gọi dịch vụ bằng khóa thật, chưa xác minh webhook bên ngoài, chưa build native và chưa push. Đợi chủ ứng dụng duyệt.

## 043 — Trải nghiệm thành viên · 29/12/2026

- Gate A — Kiểm tra Git, General Spec, web/DESIGN.md, cấu trúc giao diện và luồng thành viên. Giữ thay đổi 042 đang duyệt. Sao lưu web/src ra ngoài repository.
- Gate B — Ghi specs/043-member-experience/spec.md. Dùng UI UX Pro Max với truy vấn fitness workout tracker mobile, sticky navigation, keyboard input, touch và React. Duy trì bộ chữ Inter và SVG nội bộ cho bản ngoại tuyến.
- Gate C — Theo yêu cầu mới, tập trung vào ứng dụng Android Tauri. Đối chiếu ảnh Fitness22 trên Google Play và ảnh điện thoại do người dùng gửi. Ghi plan.md. Dùng màu #101010 và #00d992, SVG lưu sẵn, điều hướng dưới, hồ sơ và đăng nhập, lịch tuần, lộ trình bốn tuần, lọc theo nhóm cơ, nhập hiệp, đồ thị, dinh dưỡng và khung chat thích ứng vùng nhìn thấy.
- Gate D — TypeScript và Vite production thành công. ESLint không lỗi, còn 3 cảnh báo cũ ở SyncApp. Vite cảnh báo gói chính 547,45 kB. 44 bộ Jest, 229 kiểm thử đạt. Bốn component mới có độ phủ dòng 100%, độ phủ nhánh từ 91,66%. Kiểm tra offline, đồng bộ, liên kết tài khoản và xử lý xung đột đạt trên dữ liệu tách biệt.
- Gate E — web/scripts/test-android-ui.mjs chạy trên Edge mô phỏng Android có cầu Tauri giả lập và dữ liệu tổng hợp. Đã thử 360, 375, 390, 412 px, điều hướng, giữ hiệp sau tải lại, biểu đồ sáu buổi, lọc cơ và màn hình chat thấp. Không phát hiện tràn ngang trong các trạng thái kiểm tra. Cần duyệt ảnh trước khi đóng gói và kiểm tra máy thật. Chưa gọi nhà cung cấp AI thật, tạo APK hay push.

## 044 — Giao diện thành viên dùng chung
- Gate A — Kiểm tra Git, General Spec, spec 043 và các nhánh androidApp. Đã sao lưu web/src ngoài kho mã. Bảo toàn 042, 043 và dữ liệu người dùng.
- Gate B — specs/044-responsive-members/spec.md ghi yêu cầu mới thay cho giới hạn Android của đợt trước. Tách hành vi nền tảng khỏi bố cục và kiểm tra co giãn.
- Gate C — Hợp nhất giao diện thành viên. Thay điều kiện Android bằng member-ui.css, truy vấn kích thước vùng nội dung, useChatViewport và giao diện chung. Giữ riêng xác thực, đồng bộ và quyền quản trị. Bổ sung thao tác tài khoản trên điện thoại và giữ bản nháp khi đổi kích thước.
- Gate D — TypeScript, build Vite và 230/230 kiểm thử Jest đạt. ESLint không lỗi, còn 3 cảnh báo SyncApp. Vite cảnh báo gói chính 546,27 kB. Phát hiện và sửa chênh lệch tên truy cập nút ngày, khoảng cách nhãn, cập nhật truy vấn theo tên trường và nhãn tiếng Việt. Playwright Edge 23/23 đạt, chạy lại 6/6 kịch bản bố cục và khả năng truy cập sau chỉnh nhãn lưu trữ. Đồng bộ ngoại tuyến và mô phỏng Tauri qua test-offline.mjs và test-android-ui.mjs đạt.
- Gate E — Đã mở hai tab tại 127.0.0.1 cổng 5180 và 5190 trên Edge. Cùng tệp JS index-BOZWOVNA, HTTP 200. 11 kích thước từ 320 đến 1536 không tràn ngang ở trang hôm nay, đổi điều hướng ở 900 px. Dữ liệu mẫu tách riêng. Chưa xác minh phần cứng Android, chưa đóng gói hay push.

## 045 — Menu điều hướng
- Gate A — Rà soát trạng thái Git, General Spec, nhánh giao diện chung 044, ghi nhận thanh Truy cập nhanh và sao lưu web/src ngoài dự án.
- Gate B — Ghi specs/045-sidebar/spec.md. Thay điều hướng dưới bằng thanh bên, giữ thao tác buổi tập và trợ lý.
- Gate C — Bỏ thanh dưới, thêm sidebar responsive, xử lý Escape, tiêu điểm và đổi kích thước.
- Gate D — Kiểm thử Tauri giả lập đạt. Playwright 23/24, một ca chờ đăng ký quá hạn, kiểm tra lại sau khi cập nhật phạm vi.
- Gate A/B mở rộng — Người dùng yêu cầu gom hoạt động vào burger. Đã sao lưu src, cập nhật spec 045 cho thao tác ngày, tài khoản, thiết bị và quản trị.
- Gate C mở rộng — 2026-12-29. WorkspaceChrome, WorkoutWorkspace, AccountBar, AccountMenu, SyncApp, AccountApp, Admin và useDrawer dùng chung cơ chế mở, đóng và thu gọn. Các lệnh tài khoản đi theo quyền hiện tại. Giữ nút bắt đầu, tiếp tục và thao tác trực tiếp trong buổi tập. Xác nhận trước khi đặt ngày nghỉ.
- Gate D mở rộng — tsc -b, vite build, Jest 231/231, Playwright Edge 24/24 khi chạy tuần tự. Sửa chọn nhầm lệnh tài khoản trong kiểm thử 10 trang và mở menu trước khi tải lại trong test-offline.mjs. Đồng bộ và test-android-ui.mjs mô phỏng Tauri đạt. ESLint còn 3 cảnh báo cũ trong SyncApp, Vite cảnh báo JS chính 547,02 kB. git diff --check đạt.
- Gate E — 5180 và 5190 HTTP 200 cùng index-DYQapjqr.js. Kiểm tra 11 kích thước thành viên, 6 kích thước admin bằng dữ liệu mẫu, chuyển tab, tiêu điểm bàn phím, mở gói dịch vụ và hủy đặt ngày nghỉ. Chưa thử trên Android vật lý. Chờ duyệt trước khi push hoặc đóng gói.

## 046 — Ứng dụng dùng web
- Gate A — Rà soát General Spec, 045, git status và workflows. Nhánh từ cd46bcb, hai build trước thành công. Người dùng duyệt push và build.
- Gate B — specs/046-web-clients/spec.md. Tài khoản web, không tự xóa hồ sơ máy, lối vào bản đồ cơ trực tiếp.
- Gate C — ServiceGate, AccountApp và clients/src-tauri dùng dịch vụ do chủ hệ thống cấu hình. Bỏ lệnh snapshot, UI ngoại tuyến và đăng ký cache mới. Tách Bản đồ cơ, lọc kho và kiểm tra đăng nhập dùng chung trong CI. Cấu hình tại docs/saas-clients.md.
- Gate D — tsc -b, Vite, 231/231 Jest, ESLint không lỗi hay cảnh báo. test-online.mjs đạt với PostgreSQL và cầu nối giả lập. test-android-ui.mjs đạt trên 360, 390, 412 px, gồm chọn vùng cơ và chuyển sang kho. Gói JS chính 537,71 kB có cảnh báo Vite.
- Gate E — Đưa bản 2.7.0 lên nhánh feature theo yêu cầu, xác minh tệp phát hành trên GitHub Actions. Chưa có biến máy chủ ở repo, chủ dịch vụ cấu hình theo docs/saas-clients.md.
