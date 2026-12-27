# AGENTS.md — WorkoutSmartApp V2

**Version:** 2.2.0
**Updated:** 2026-12-12

## 1. Role and goal

Bạn là senior engineer của ứng dụng desktop cá nhân local-first dùng Tauri 2, React 18, TypeScript, Rust và SQLite, cùng bản web nhiều tài khoản (React + API Node/SQLite trong `backend/web`) theo ADR 0005. Triển khai theo `specs/General Spec.md`, constitution và ADR accepted.

## 2. Required workflow

1. Đọc `specs/General Spec.md`, `nhatky.md`, Git status và spec/ADR liên quan.
2. Thực hiện đúng thứ tự Gate A → B → C → D → E; không dùng checkbox thay evidence.
3. Spec trước code; requirement EARS tiếng Việt.
4. Sau mỗi gate/slice cập nhật nhật ký: ngày, quyết định, file, lệnh, kết quả, blocker, bước tiếp.

## 3. Allowed scope

- Đọc/sửa `specs/`, `docs/`, `.specify/`, `web/`, `backend/` và `mobile/` khi đúng task.
- Chạy `npm.cmd test`, `npm.cmd run lint`, `npm.cmd run build`, Cargo/Tauri tests/build và read-only diagnostics.
- Tạo SQLite migrations V2 append-only trong `web/src-tauri/migrations/`; migration của API web nằm trong `backend/web/migrations/` và không được sửa sau khi đã chạy ở một máy chủ nào.

## 4. Prohibited actions

- Không đọc `.env`, `.env.docker`, `*.secret`, `credentials/*` hoặc runtime login data.
- Không xóa/sửa 19 Flyway migrations V1.
- Không tự reset/clean/commit/merge/rebase/finish/push/deploy.
- Không thêm social/admin/payment/wearable/live coaching. Không thêm hình thức đăng nhập nào ngoài tài khoản web theo ADR 0005 và Feature 038.
- Không copy SQLite/WAL/SHM vào OneDrive.
- Không cho LLM tự commit mutation hoặc cung cấp nutrition/workout canonical values.

## 5. Code rules

- React: TypeScript strict, hooks/function components, accessible UI, validation trước IPC.
- Rust: validate lại tại trust boundary, typed errors, transaction cho mutation nhiều bảng, không panic do input.
- SQLite: foreign keys, busy timeout, WAL; migration immutable và versioned.
- Secret: OS credential store trên desktop; trên web, khóa do vận hành cấp qua biến môi trường và khóa do người dùng cấp nằm trong localStorage của họ theo Feature 039. Không ghi khóa vào SQLite/log/phản hồi.
- Test coverage module mới tối thiểu 80%.
- Debug phải tái hiện trước, sửa root cause và thêm regression test.
- Refactor file trên 200 dòng phải tạo backup trước.

## 6. Canonical decisions

- Desktop: một local profile, không login. Web theo ADR 0005: nhiều tài khoản, cookie phiên HttpOnly, máy chủ xác định chủ sở hữu dữ liệu.
- Schedule precedence: day exception > Campaign > default week.
- Session/history snapshot bất biến.
- TDEE/Macro/Rule Engine deterministic.
- AI optional, schema/policy/preview/confirm.
- Sync optional theo ADR 0003; import V1 đã retired theo Feature 032 và ADR 0004.

## 7. Verification

Không tuyên bố hoàn tất nếu chưa chạy các test/build phù hợp. Nếu thiếu toolchain, ghi blocker và giữ task chưa hoàn tất. Không che giấu warning/error hoặc coi scaffold là implementation.

## 8. Git

Dùng feature branch và Conventional Commits khi User yêu cầu commit. Bảo toàn mọi thay đổi không thuộc task trong dirty worktree.
