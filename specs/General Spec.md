# WorkoutSmartApp V2 — General Specification

**Version:** 2.5.4
**Status:** APPROVED BASELINE
**Owner:** Trần Quang Đạt
**Date:** 2026-11-21

## 1. Product baseline

WorkoutSmartApp V2 là ứng dụng desktop cá nhân, local-first cho một người dùng. Ứng dụng hỗ trợ lập lịch tập, thực hiện buổi tập, dinh dưỡng, pantry, thống kê và trợ lý AI tùy chọn. Tất cả chức năng cốt lõi hoạt động offline; không cần tài khoản WorkoutSmartApp.

Runtime V2 dùng Tauri 2 + React 18 + TypeScript + Rust + SQLite. OneDrive chỉ là transport đồng bộ tùy chọn theo ADR 0003. Spring Boot/PostgreSQL/Flyway V1 không thuộc runtime hoặc sản phẩm bàn giao V2; import V1 đã retired theo Feature 032.

## 2. Phạm vi

### In scope

- Một hồ sơ cá nhân trên mỗi installation; onboarding và settings.
- Thư viện bài tập local, custom exercise và media local.
- Lịch tuần mặc định, ngoại lệ ngày, Campaign Queue và snapshot.
- Workout execution: sets, reps, weight, duration, rest, RPE/RIR/pain tùy chọn.
- Body metrics, BMR/TDEE, calorie target, macro và nhật ký ăn.
- Pantry, meal planning, grocery list và trạng thái planned/eaten riêng biệt.
- Thống kê cá nhân: weight, volume, PR, adherence, nutrition và streak.
- Intelligent PT BYOK qua provider do User cấu hình; mọi mutation có preview/confirm.
- OneDrive encrypted record sync tùy chọn.

### Out of scope

- Registration/login/OTP/JWT/RBAC và tài khoản nhiều người dùng.
- Friends, leaderboard nhiều người, challenge cộng đồng, feed, post/comment/like.
- Multi-user admin, payment, wearable, live coaching, chẩn đoán y khoa.
- LLM làm nguồn canonical cho nutrition/workout hoặc tự áp dụng mutation.

## 3. UC registry

UC-01 đến UC-24 thuộc V1 và không được tái sử dụng. UC-01/02/03/14/15/18/20 được RETIRED; các UC còn lại được SUPERSEDED bởi V2 khi semantics đổi.

| UC | Tên | Trạng thái |
| --- | --- | --- |
| UC-25 | Onboarding và hồ sơ local | Active |
| UC-26 | Lịch tuần mặc định | Active |
| UC-27 | Campaign Queue và ngoại lệ ngày | Active |
| UC-28 | Workout execution và lịch sử | Active |
| UC-29 | Thư viện/custom exercise | Active |
| UC-30 | Body metrics, TDEE, macro, food log | Active |
| UC-31 | Pantry và meal planning | Active |
| UC-32 | Thống kê cá nhân | Active |
| UC-33 | Intelligent PT và controlled tools | Active |
| UC-34 | OneDrive encrypted record sync | Active |
| UC-35 | Settings, export và import V1 | RETIRED — User không cần dữ liệu V1 |
| UC-36 | LLM Providers và chat panel bên phải kiểu Zed | Active |
| UC-37 | AI conversation threads local-first | Active |
| UC-38 | Cài đặt và kiểm chứng commercial release | Active |
| UC-39 | Premium desktop UI/UX và accessible navigation | Active |
| UC-40 | LLM Provider Settings parity với Zed | Active |

Chi tiết lifecycle feature V1 nằm tại `specs/V2-feature-lifecycle.md`.

## 4. Functional requirements

### Hồ sơ và local persistence

- **FR-V2-001** WHEN mở ứng dụng lần đầu, THE hệ thống PHẢI khởi tạo SQLite versioned trong app data và hiển thị onboarding mà không yêu cầu đăng nhập.
- **FR-V2-002** WHEN User lưu hồ sơ hợp lệ, THE hệ thống PHẢI lưu profile và history snapshot trong cùng transaction trước khi báo thành công.
- **FR-V2-003** WHERE offline, THE hệ thống PHẢI cho phép dùng mọi tính năng cốt lõi ngoại trừ AI remote và sync.
- **FR-V2-004** WHEN migration chạy lại, THE hệ thống PHẢI giữ nguyên dữ liệu và không chạy migration đã áp dụng lần hai.

### Lịch và tập luyện

- **FR-V2-005** WHEN resolve lịch một ngày, THE hệ thống PHẢI áp dụng thứ tự ngoại lệ ngày > Campaign active > lịch tuần mặc định theo ADR 0002.
- **FR-V2-006** WHEN bắt đầu buổi tập, THE hệ thống PHẢI tạo session snapshot độc lập với template.
- **FR-V2-007** WHEN hoàn thành hiệp, THE hệ thống PHẢI lưu kết quả ngay và khởi động rest timer; double-click PHẢI chỉ tạo một mutation.
- **FR-V2-008** WHEN sửa lịch sau khi session bắt đầu, THE hệ thống PHẢI giữ nguyên session/history snapshot.
- **FR-V2-009** WHEN Campaign hết hạn hoặc kết thúc sớm, THE hệ thống PHẢI rollover idempotent theo local date và chuyển sang Campaign kế tiếp hoặc lịch mặc định.

### Dinh dưỡng

- **FR-V2-010** WHEN đủ sex/age/height/weight/activity, THE hệ thống PHẢI tính BMR Mifflin-St Jeor và TDEE bằng logic local deterministic.
- **FR-V2-011** WHEN User đặt mục tiêu năng lượng, THE hệ thống PHẢI cho phép nhận đề xuất cá nhân hóa hoặc nhập mức điều chỉnh so với TDEE; KHÔNG được bắt buộc một mức giảm/tăng cố định. Mọi đề xuất PHẢI qua safety policy và chỉ có hiệu lực sau khi User xác nhận.
- **FR-V2-011A** WHEN User hỏi trợ lý AI về mục tiêu calo, THE hệ thống PHẢI cho AI giải thích và đề xuất dựa trên hồ sơ/dữ liệu hiện có; LLM KHÔNG được tự ghi mục tiêu hoặc vượt policy deterministic.
- **FR-V2-012** WHEN tạo meal plan, THE hệ thống PHẢI giữ planned riêng với eaten; chỉ xác nhận đã ăn mới cập nhật food log/pantry.
- **FR-V2-013** WHERE nutrition hoặc unit conversion thiếu, THE hệ thống PHẢI trả `needs_input`, không tự bịa số.

### AI và sync

- **FR-V2-014** WHERE không có provider hoặc mất mạng, THE hệ thống PHẢI giữ toàn bộ flow deterministic hoạt động.
- **FR-V2-015** WHEN AI đề xuất mutation, THE hệ thống PHẢI validate schema/policy, hiển thị preview/diff và chỉ commit sau xác nhận.
- **FR-V2-016** WHEN lưu provider key, THE hệ thống PHẢI lưu secret trong OS credential store và không ghi plaintext vào SQLite/log/browser storage.
- **FR-V2-017** WHEN local mutation thuộc tập đồng bộ, THE hệ thống PHẢI ghi domain row và sync outbox trong cùng transaction.
- **FR-V2-018** WHEN nhận change lặp/out-of-order, THE hệ thống PHẢI replay idempotent và resolve LWW bằng HLC theo ADR 0003.
- **FR-V2-019 (RETIRED)** Import V1 không còn thuộc sản phẩm từ Feature 032.
- **FR-V2-020** WHEN User mở Settings, THE hệ thống PHẢI cho phép quản lý nhiều LLM provider/model mà không trả secret về frontend.
- **FR-V2-021** WHEN User cấu hình provider remote hoặc local, THE Rust boundary PHẢI validate endpoint, credential và model trước khi kết nối.
- **FR-V2-022** WHEN User mở trợ lý, THE ứng dụng PHẢI hiển thị chat panel bên phải với provider/model selector và composer có cancel.
- **FR-V2-023** WHEN viewport hẹp, THE chat panel PHẢI chuyển thành overlay accessible có close/Escape thay vì làm hỏng nội dung chính.
- **FR-V2-024** WHEN provider trả output, THE adapter PHẢI chuẩn hóa text/proposal/error, giới hạn stream và không persist raw response.
- **FR-V2-025** WHEN proposal có mutation, THE ứng dụng PHẢI tiếp tục áp dụng schema/policy/preview/confirm trước khi commit.
- **FR-V2-026** WHERE không có provider khả dụng, THE chat panel PHẢI tiếp tục hỗ trợ trợ lý deterministic offline.
- **FR-V2-027** WHEN User tạo hoặc chuyển thread, THE ứng dụng PHẢI giữ lịch sử hội thoại của từng thread độc lập trong SQLite local.
- **FR-V2-028** WHEN gửi lượt hỏi tiếp theo, THE Rust boundary PHẢI dựng context nhiều lượt đã chuẩn hóa với giới hạn số message/kích thước trước khi gọi provider.
- **FR-V2-029** WHEN provider trả kết quả thành công, THE hệ thống PHẢI lưu user message và normalized assistant text trong cùng transaction; KHÔNG lưu raw response hoặc secret.
- **FR-V2-030** WHEN User đổi tên, archive hoặc xóa thread, THE hệ thống PHẢI validate ID/title và áp dụng hành động local idempotent; thread đang chạy KHÔNG ĐƯỢC bị xóa.
- **FR-V2-031** WHERE request provider lỗi hoặc bị cancel, THE hệ thống KHÔNG ĐƯỢC ghi assistant message giả hoặc partial response vào lịch sử.

### Commercial distribution

- **FR-V2-032** WHEN tạo commercial release, THE pipeline PHẢI đồng bộ version, metadata publisher/copyright, EULA, checksum và release note trước khi package.
- **FR-V2-033** WHEN User cài ứng dụng, THE NSIS installer PHẢI yêu cầu chấp nhận EULA và chặn downgrade mặc định.
- **FR-V2-034** WHEN giao customer bundle, THE pipeline PHẢI dùng exact allowlist và từ chối secret, database/WAL/SHM, runtime log, source map hoặc source code ngoài contract.
- **FR-V2-035** WHEN User đọc disclosure, THE tài liệu PHẢI nêu rõ local data, credential store, AI/OneDrive tùy chọn và giới hạn không phải tư vấn y khoa.
- **FR-V2-036** WHERE artifact chưa ký, THE release PHẢI công bố `NotSigned` và KHÔNG ĐƯỢC tuyên bố đã ký/không có SmartScreen warning.
- **FR-V2-037** WHEN tạo dependency inventory, THE pipeline PHẢI lấy package/version/license từ lockfile/metadata hiện hành.

### Premium desktop UI/UX

- **FR-V2-038** WHEN mở workspace, THE hệ thống PHẢI hiển thị navigation có nhóm, trạng thái active không chỉ dựa màu và ngữ cảnh trang nhất quán.
- **FR-V2-039** WHEN mở trang Hôm nay, THE hệ thống PHẢI ưu tiên buổi tập và CTA bắt đầu/tiếp tục trước thao tác phụ.
- **FR-V2-040** WHEN viewport dưới 900 px, THE navigation PHẢI dùng drawer accessible và nội dung không được horizontal overflow từ 320 px.
- **FR-V2-041** WHEN dùng bàn phím, THE action tương tác PHẢI có accessible name, focus visible và target tối thiểu 44 px.
- **FR-V2-042** WHEN render loading/empty/error/success, THE hệ thống PHẢI dùng text rõ nghĩa và component visual nhất quán, không chỉ dùng màu.
- **FR-V2-043** WHEN áp dụng redesign, THE hệ thống PHẢI giữ nguyên domain behavior, local-first boundary và AI preview/confirm hiện có.
- **FR-V2-044** WHEN hiển thị module pantry cho User, THE giao diện PHẢI dùng thuật ngữ “Kho thực phẩm” và “kế hoạch bữa ăn”; tên kỹ thuật chỉ được tồn tại trong code/persistence contract.
- **FR-V2-044A** WHEN User mở phần Dinh dưỡng, THE giao diện PHẢI phân biệt rõ “Kho thông tin dinh dưỡng”, “Kho thực phẩm” và “Thực đơn”; ngày là đơn vị plan, tuần/tháng là chế độ xem.
- **FR-V2-045** WHEN User mở bất kỳ workspace nào từ cửa sổ 360×560 trở lên, THE hệ thống PHẢI co giãn theo viewport, không tạo horizontal overflow, không để form/action vượt khung và PHẢI chuyển nhóm thao tác thành bố cục dọc khi không đủ chiều rộng.
- **FR-V2-046** WHEN User mở LLM Providers, THE hệ thống PHẢI trình bày provider thành section phẳng có icon/divider và điều khiển hai cột tương đương Zed Settings, không dùng dashboard card grid.
- **FR-V2-047** WHEN User thêm compatible provider, THE hệ thống PHẢI mở popover chọn protocol rồi mở sub-page cấu hình có Back/Save.
- **FR-V2-048** WHILE API key chưa cấu hình, THE hệ thống PHẢI nhận key qua input write-only; WHILE đã cấu hình, THE hệ thống PHẢI chỉ hiển thị trạng thái và hành động đặt lại.
- **FR-V2-049** WHEN User cấu hình provider, THE hệ thống PHẢI giữ CRUD/model discovery/connection test hiện có và không trả secret về frontend.
- **FR-V2-050** WHEN provider UI hiển thị ở viewport hẹp, THE hệ thống PHẢI xếp mô tả/control theo chiều dọc, giữ target 44 px và không overflow ngang.
- **FR-V2-051** IF thao tác provider lỗi, THEN THE hệ thống PHẢI giữ context, hiển thị lỗi typed và không báo thành công giả.

## 5. Domain invariants

- Streak cá nhân là số tuần liên tiếp có ít nhất ba workout sessions completed.
- TDEE/macro, workout rules và policy validators là canonical; LLM chỉ đề xuất/giải thích.
- Session và meal eaten là transaction data; template edit không viết lại lịch sử.
- SQLite migrations append-only; không sửa/xóa 19 Flyway migration V1.
- Stable UUID, record version, device ID và HLC được dùng cho entity đồng bộ.
- Delete đồng bộ dùng tombstone; không copy file SQLite/WAL/SHM lên OneDrive.

## 6. Data baseline

D1 bắt đầu với `app_metadata`, `personal_profile`, `profile_history` và `schema_migrations`. Các slice sau bổ sung bảng bằng migration mới. Profile có ID cố định nội bộ nhưng API/IPC không cho caller chọn owner tùy ý.

Mọi timestamp audit/sync lưu UTC; lịch kế hoạch dùng ISO local date cùng IANA timezone. Decimal nutrition/weight không dùng floating point cho phép tính canonical nếu gây sai số tích lũy.

## 7. Security and privacy

- Tauri capabilities least privilege và CSP explicit ở release.
- IPC validate cả TypeScript lẫn Rust; Rust/database là trust boundary cuối.
- Không đọc/commit `.env`, `*.secret`, `credentials/*` hoặc data đăng nhập Tay Chợ.
- Prompt coi user/food/pantry text là untrusted data; không đưa secret vào prompt/log.
- Sync payload authenticated-encrypted; recovery/pairing do User chủ động.

## 8. Non-functional requirements

- Today/profile local response p95 dưới 300 ms với database bình thường.
- Start workout từ Home tối đa hai tương tác.
- Keyboard accessible; lỗi có text, không chỉ màu; touch target tối thiểu 44 px.
- Module mới đạt tối thiểu 80% line coverage khi toolchain hỗ trợ đo.
- Build release không phụ thuộc Spring Boot/PostgreSQL/network.
- Commercial customer ZIP có exact allowlist, SHA-256 manifest và dependency inventory tái tạo được.

## 9. Acceptance gates

- **A:** Audit/conflict/ADR hoàn tất.
- **B:** General Spec, constitution, AGENTS và feature lifecycle nhất quán.
- **C:** Schema, IPC, state machines, threat model, tests và tasks được duyệt.
- **D1:** Fresh install/onboarding/edit/reopen/offline/migration retry có test và desktop build.
- **D2–D8:** Mỗi vertical slice có unit/integration/acceptance evidence riêng.
- **E:** Lint/typecheck/unit/integration/e2e/Rust tests/desktop build/migration/sync/security tests pass.

Không được dùng checkbox hoặc tài liệu thay cho test/build evidence.

## 10. Architecture references

- `docs/ADR/0001-desktop-local-first.md`
- `docs/ADR/0002-schedule-campaign-resolution.md`
- `docs/ADR/0003-onedrive-record-sync.md`
- `docs/ADR/0004-v1-data-import.md` — RETIRED bởi Feature 032

## Bản web nhiều tài khoản

Theo ADR 0005 và Feature 038, bản web yêu cầu đăng nhập và lưu dữ liệu trên máy chủ. Ràng buộc offline và một profile local áp dụng cho desktop.
