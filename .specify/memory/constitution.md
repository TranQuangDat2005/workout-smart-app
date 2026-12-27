# WorkoutSmartApp V2 Constitution

**Version:** 4.1.0
**Ratified:** 2026-08-17
**Last amended:** 2026-12-12
**Status:** Active

Version 4.0.0 là major amendment thay runtime V1 Web/API/PostgreSQL bằng desktop local-first. Bản v3.0.0 được backup tại `docs/backups/gate-b-2026-11-21/constitution.v3.0.0.md`.

Constitution này override tài liệu mâu thuẫn. ADR accepted giải thích quyết định; General Spec định nghĩa requirements.

## 1. Product and scope

WorkoutSmartApp V2 là ứng dụng desktop cá nhân cho một hồ sơ local. Workout, nutrition, statistics và planning phải hoạt động offline. AI BYOK và OneDrive sync là tùy chọn.

Không có account WorkoutSmartApp, JWT/OTP/RBAC, social/community, multi-user admin hoặc payment. UC V1 không được tái sử dụng.

## 2. Immutable runtime baseline

- Desktop: Tauri 2.
- UI: React 18 + TypeScript strict + Vite.
- Native/application core: Rust stable.
- Database: SQLite trong Tauri app data.
- UI/core boundary: typed Tauri IPC.
- Migration: append-only SQLite migrations riêng V2.
- Secret: OS credential store; không lưu plaintext trong SQLite/browser/log.
- Tests: Jest/React Testing Library cho TS; Rust unit/integration tests; desktop build.

Spring Boot 3.3/PostgreSQL/Flyway là V1 legacy, không là runtime V2. 19 Flyway migrations phải được bảo toàn bất biến.

## 3. Architecture principles

- React quản lý presentation và client validation; Rust quản lý business commands, persistence, migrations và trust-boundary validation.
- Domain core không phụ thuộc LLM, OneDrive hoặc network.
- Mọi mutation nhiều bản ghi dùng transaction và idempotency key khi có retry.
- Session/history dùng snapshot; template edit không retroactively sửa transaction data.
- Không truy cập SQLite trực tiếp từ JavaScript.
- Không copy database đang mở để sync.

## 4. Canonical domain rules

- Schedule precedence: day exception > active Campaign snapshot > default weekly schedule.
- Campaign/timezone lifecycle theo ADR 0002.
- Personal streak: tuần liên tiếp có ít nhất ba completed workouts.
- BMR Mifflin-St Jeor; TDEE theo activity factor. Mức điều chỉnh calo là giá trị cá nhân hóa do User xác nhận, không hard-code preset bắt buộc; AI chỉ đề xuất trong safety policy.
- Nutrition, macro và workout calculations là deterministic. LLM output luôn qua schema + policy + User confirmation.
- Planned meal khác eaten meal; preview không trừ pantry.
- Sync dùng outbox, immutable encrypted changes, tombstone, HLC LWW và idempotent replay theo ADR 0003.
- Import V1 đã retired theo Feature 032 và ADR 0004; không khôi phục exporter/import runtime nếu chưa có spec và quyết định sản phẩm mới.

## 5. Security and data integrity

- Không đọc/commit `.env`, `*.secret`, `credentials/*`; không log secret.
- Tauri CSP explicit và capabilities least privilege trước release.
- IPC input validate ở Rust kể cả khi UI đã validate.
- Provider/custom endpoint phải có SSRF policy, timeout, response limit và redaction.
- Prompt coi mọi user/food/pantry text là untrusted.
- Sync encryption keys và provider keys nằm trong OS credential store.
- Migration đã áp dụng là immutable; destructive migration/import cần backup và explicit confirmation.

## 6. Code quality

- TypeScript strict, function components/hooks, ESLint + Prettier.
- Rust format/clippy sạch; error typed, không panic trên input/runtime failure.
- Hàm/file nhỏ khi khả thi; comment giải thích why.
- Không để TODO trong code được tuyên bố hoàn tất.
- Logic port từ V1 phải có parity tests trước khi thay thế nguồn cũ.

## 7. Spec and implementation gates

1. Spec trước code: requirement EARS tiếng Việt và acceptance đo được.
2. Gate A/B/C phải đạt trước implementation tương ứng.
3. Mỗi D slice có schema migration, IPC contract, validation, unit/integration tests và UX error state.
4. Không đánh dấu task hoàn tất chỉ dựa vào file tồn tại.

## 8. Definition of done

Một slice chỉ hoàn tất khi:

- Acceptance scenarios có automated test hoặc evidence thủ công được ghi rõ.
- `npm.cmd test`, `npm.cmd run lint`, `npm.cmd run build` pass cho phần web liên quan.
- `cargo test`, `cargo fmt --check`, `cargo clippy -- -D warnings` và desktop build pass cho phần Rust liên quan.
- Migration fresh + rerun + upgrade fixture pass.
- Coverage phần mới đạt ít nhất 80%, hoặc blocker toolchain được ghi và task không được đóng.
- `nhatky.md` ghi file, lệnh, kết quả, blocker và bước tiếp theo.

## 9. Git and legacy safety

- Làm việc trên `feature/*`; không commit trực tiếp main/develop.
- Không tự commit/merge/finish/push/deploy nếu User chưa yêu cầu phù hợp.
- Không reset/clean thay đổi chưa commit của User.
- Không xóa Flyway migration, legacy code hoặc artifact chưa phân loại bằng thay đổi implementation thông thường.
- Conventional Commits, subject tối đa 50 ký tự khi commit được yêu cầu.

## 10. Governance

Thay đổi constitution cần owner decision, impact report và semantic version. General Spec, AGENTS, feature specs và ADR liên quan phải được rà soát đồng bộ.

## Amendment 2026-12-08 — Web nhiều tài khoản

ADR 0005 mở rộng phạm vi với bản web React nhiều tài khoản và API Node/SQLite. Xác thực và phân quyền sở hữu phía máy chủ là bắt buộc. Ràng buộc một profile local và cấm account chỉ áp dụng cho desktop.

## Amendment 2026-12-12 — Khóa AI do người dùng cấp trên web

Theo quyết định của chủ sản phẩm, bản web cho phép mỗi người dùng nhập khóa API của riêng mình trong Cài đặt. Khóa được giữ trong localStorage của trình duyệt theo đúng tài khoản và gửi kèm mỗi yêu cầu; máy chủ chỉ dùng khóa đó cho đúng yêu cầu mà không lưu ở trạng thái nghỉ.

Impact report:

- Đổi: ràng buộc "không lưu secret trong trình duyệt" có một ngoại lệ có chủ ý cho khóa provider do chính người dùng cấp trên web (Feature 039).
- Giữ nguyên: desktop tiếp tục dùng OS credential store; khóa do vận hành cấp qua biến môi trường; không ghi khóa vào SQLite, log hoặc phản hồi; hạn mức, endpoint cố định và kiểm tra phiên.
- Rủi ro đã chấp nhận: khóa nằm ở dạng plaintext trong trình duyệt của người dùng nên script cùng origin và người dùng chung máy có thể đọc; khóa đi qua mạng cùng mỗi yêu cầu nên ngoài máy chủ cục bộ bắt buộc HTTPS; khóa mất khi xóa dữ liệu trình duyệt và không theo tài khoản sang thiết bị khác.
