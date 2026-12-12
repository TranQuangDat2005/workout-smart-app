# Gate A Audit — WorkoutSmartApp V2

**Ngày:** 2026-11-21  
**Nhánh quan sát:** `feature/intelligent-pt-nutrition`  
**Kết luận:** Gate A đạt sau khi chấp thuận ADR 0001–0004; chưa được phép coi Gate B/C/D là đạt.

## 1. Bằng chứng repository

### Git và tài liệu

- HEAD `a5f04fa` cũng là `develop`; worktree có thay đổi tracked của feature 020 và nhiều file chưa theo dõi. Không commit, reset, clean, merge hoặc finish branch trong audit.
- `specs/General Spec.md` v0.5 và constitution v3.0.0 vẫn canonical cho V1 Web/API/PostgreSQL, không phản ánh desktop V2.
- `AGENTS.md` v1.8.0 vẫn yêu cầu Spring Boot/PostgreSQL/JWT/social và còn ghi “chưa có code”; trạng thái này sai so với repository.
- `scope-decision-personal-app.md` chốt single-user nhưng kiến trúc Spring/PostgreSQL đã bị quyết định desktop V2 supersede. Giữ file làm lịch sử, không dùng làm kiến trúc runtime.
- Feature 021 có spec/plan/tasks D1 nhưng được tạo trước khi Gate A–C hoàn tất. Checkbox không thay thế build/test evidence.

### Code

- Backend V1 có 182 Java production files, 32 Java test files và các module auth/admin/social/feed; đây là implementation thật, không phải dự án SPEC-only.
- Web V1 vẫn có login/register/OTP, `Protected` routes, JWT context và API services. Chưa có route tree local-first.
- `web/src-tauri/` chỉ có `main.rs`, `build.rs`, config và capability. Thiếu Cargo manifest, library entry, migrations và persistence.
- `tauri.conf.json` hiện không parse được do URL bị chèn cú pháp Markdown. `csp` đang null trong nội dung scaffold.
- Hai thư mục `backend/WorkoutSmart.Api*` chỉ chứa `bin/obj`, không có source hoặc project file ngoài build artifacts; không phải implementation V2 có thể tái sử dụng. Không xóa trong Gate A.
- Code deterministic có thể port sau parity tests: `TdeeCalculator`, Rule Engine, một phần validation/tracking. Chúng đang phụ thuộc entity/repository V1 nên không copy nguyên khối.

### Dữ liệu và migration

- Có đúng 19 Flyway migrations tracked: `V1__init.sql` đến `V19__social_feed.sql`; không file nào xuất hiện trong Git diff.
- V2 chưa có SQLite migration. Không dùng lại numbering Flyway cho SQLite.
- Không đọc `.env`, `.env.docker`, secret hoặc credentials trong audit.

## 2. Conflict matrix

| Thành phần | Trạng thái thật | Baseline V2 | Hành động/gate |
| --- | --- | --- | --- |
| General Spec v0.5 | Web/API, multi-user, JWT, social/admin | Desktop single-user, offline | Viết lại V2 ở Gate B; giữ UC cũ dạng retired |
| Constitution v3.0 | Spring/PostgreSQL immutable | Tauri/React/SQLite | Major amendment ở Gate B |
| AGENTS.md | Stack/quyền/test V1, trạng thái sai | Quy tắc desktop + bảo toàn legacy | Đồng bộ ở Gate B |
| Scope decision cũ | Single-user nhưng Spring/PostgreSQL | Desktop local-first | Đánh dấu historical/superseded ở Gate B |
| Feature 001 profile | JWT user/account delete | One local profile + history | Supersede bằng UC mới, không reuse UC-10 semantics mâu thuẫn |
| Feature 002 nutrition | Server/JPA, owner theo user | Local deterministic SQLite | Giữ công thức; viết mapping V2 |
| Feature 003 social | Friends/feed/leaderboard | Out of scope | Retire, giữ lịch sử |
| Feature 005 stats | Server batch/cache | Local derived stats | Adapt sang local queries/materialization |
| Feature 006 admin | Multi-user/admin | Out of scope | Retire phần account/content admin; local library settings là UC mới |
| Feature 007 auth | OTP/JWT/bcrypt | Không account | Retire toàn bộ |
| Feature 008/009 workout | REST/PostgreSQL/offline queue | SQLite là primary | Port invariants, bỏ client-server sync semantics |
| Feature 011–017 | V1 REST/web extensions | Chọn lọc theo desktop scope | Gate B lập bảng keep/adapt/retire từng feature |
| Feature 020 AI/pantry | Backend BYOK theo user | Local profile, OS credential store | Rewrite ownership/contracts ở Gate B/C |
| Feature 021 | D1 spec sơ bộ | Chỉ hợp lệ sau canonical V2 | Refine ở Gate B/C; chưa implement |
| React V1 | Protected routes + HTTP APIs | Onboarding + typed IPC | Refactor theo vertical slice, không big-bang delete |
| Spring V1 | 182 files, 19 migrations | Legacy/read-only | Freeze; port algorithms qua tests |
| Tauri scaffold | Incomplete, config invalid | Rust core + SQLite + IPC | Sửa sau Gate C tasks |
| ASP.NET artifacts | Chỉ `bin/obj` | Không thuộc V2 | Không sử dụng; cleanup cần yêu cầu riêng |
| OneDrive | Chưa có code/protocol | Encrypted record changes | ADR 0003; adapter folder trước Graph |
| Legacy import | Chưa có | Explicit, versioned, idempotent | ADR 0004; implement ở slice riêng |

## 3. Quyết định Gate A

- ADR 0001 chốt runtime desktop và ranh giới React/Rust/SQLite.
- ADR 0002 chốt precedence ngoại lệ ngày > Campaign > lịch mặc định cùng lifecycle/timezone.
- ADR 0003 chốt encrypted record-sync, HLC LWW, outbox, tombstone và crash recovery.
- ADR 0004 chốt bảo toàn Flyway, explicit import và xử lý legacy multi-user.

## 4. Gate check

| Điều kiện Gate A | Bằng chứng | Kết quả |
| --- | --- | --- |
| Kiểm kê Git/code/spec/migration | Mục 1 và lệnh trong `nhatky.md` | Pass |
| Conflict matrix V2/V1 | Mục 2 | Pass |
| Desktop architecture | ADR 0001 | Pass |
| Campaign edge cases | ADR 0002 | Pass |
| OneDrive conflict/encryption/crash | ADR 0003 | Pass ở mức quyết định; test thuộc D7/E |
| Migration/import safety | ADR 0004 | Pass ở mức quyết định; fixture test thuộc D/E |
| Không thay đổi code trước plan | Gate A chỉ sửa docs | Pass |

## 5. Blocker và bước tiếp theo

Không có blocker cho Gate B. Gate B phải cập nhật canonical docs trước khi sửa scaffold Tauri:

1. General Spec V2 và UC registry mới; đánh dấu retired, không tái sử dụng ID.
2. Constitution major version cho desktop local-first.
3. AGENTS.md theo stack/quyền/test V2.
4. Feature matrix keep/adapt/retire và rewrite feature 020/021.
5. Acceptance EARS cho offline, Campaign, local profile, AI optional và sync optional.

Gate C sau đó mới chốt crate/schema/IPC/tool contracts/threat model/tasks. Không dùng các checkbox D1 hiện tại làm quyền bỏ qua Gate B/C.
