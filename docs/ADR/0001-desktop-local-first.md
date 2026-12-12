# ADR 0001 — Desktop local-first cho WorkoutSmartApp V2

**Ngày:** 2026-11-21  
**Trạng thái:** Accepted  
**Thay thế:** Kiến trúc Web/API/PostgreSQL trong V1 đối với runtime V2

## Bối cảnh

V1 là React SPA gọi Spring Boot REST API, dùng PostgreSQL, JWT và mô hình nhiều người dùng. Quyết định sản phẩm ngày 2026-11-21 chuyển V2 thành ứng dụng desktop cá nhân, hoạt động offline, không cần tài khoản WorkoutSmartApp. Repository vẫn chứa code và 19 Flyway migration V1; các artifact này phải được bảo toàn để tham khảo và nhập dữ liệu có kiểm soát.

Scaffold Tauri hiện có trong `web/src-tauri/` chưa phải implementation chạy được: thiếu `Cargo.toml`, `src/lib.rs`, SQLite migration; `tauri.conf.json` không parse được và React vẫn dùng protected routes/JWT của V1.

## Quyết định

1. V2 dùng Tauri 2, React 18, TypeScript strict và SQLite cục bộ. Mỗi installation có đúng một hồ sơ đang hoạt động và không có login, OTP, JWT hoặc RBAC.
2. Rust core sở hữu database, migration, transaction và các business command local. React chỉ truy cập qua typed Tauri IPC; không mở SQLite trực tiếp từ JavaScript.
3. Database nằm trong `app_data_dir`, không đặt trong source tree hoặc thư mục OneDrive. SQLite bật `foreign_keys`, `busy_timeout` và WAL; migration V2 có version riêng, append-only.
4. Persistence D1 dùng một application database service và serialize write transactions. Công việc blocking chạy ngoài UI thread. Lựa chọn crate cụ thể được khóa ở Gate C sau compile spike; không để UI contract phụ thuộc crate.
5. Secret của LLM và sync key lưu trong OS credential store. SQLite chỉ lưu fingerprint, trạng thái và metadata không nhạy cảm.
6. CSP phải explicit và tối thiểu; không chấp nhận `csp: null` ở build phát hành. Tauri capabilities áp dụng least privilege.
7. Spring Boot/PostgreSQL, frontend V1 và Flyway V1 không bị xóa trong chuyển đổi. Chúng là legacy implementation/read-only source để đối chiếu thuật toán và import; không chạy như backend của V2.
8. Có thể tái sử dụng thuật toán deterministic đã có (TDEE, macro, Rule Engine) sau khi tách khỏi entity/API V1 và có test parity. Không tái sử dụng lớp auth, social, admin hoặc ownership theo JWT.

## Ranh giới module

```text
React views/state
      │ typed commands/events
      ▼
Tauri IPC boundary
      │ validate + authorize capability
      ▼
Rust application/domain services
      │ transaction + migration
      ▼
SQLite in app_data_dir
```

Adapter LLM, credential store và OneDrive nằm ngoài domain core. Core workout/nutrition/statistics không phụ thuộc mạng hoặc provider.

## Hệ quả

- Gate B phải viết lại General Spec, constitution và AGENTS.md; các UC auth/social/admin được đánh dấu retired, không tái sử dụng mã.
- Gate C phải định nghĩa SQLite schema, IPC contracts, threat model, migration runner và test matrix trước khi code D1.
- Scaffold Tauri hiện tại chỉ là bằng chứng thử nghiệm, không phải acceptance evidence.
- Mobile, Spring REST API và PostgreSQL không thuộc runtime V2; dữ liệu V1 chỉ đi vào V2 qua importer trong ADR 0004.

## Tiêu chí kiểm chứng

- Fresh install tạo database versioned trong app data và chạy hoàn toàn offline.
- React không chứa credential/database access trực tiếp.
- Không có login redirect hoặc dependency bắt buộc vào Spring Boot trong V2 route tree.
- Desktop test/build chứng minh CSP/capabilities, migration và persistence trước khi D1 được coi là hoàn tất.
