# WorkoutSmartApp V2

Ứng dụng tập luyện và dinh dưỡng cá nhân, gồm hai runtime dùng chung một bộ React/TypeScript:

- **Desktop (Tauri 2, Rust, SQLite):** local-first, một hồ sơ trên mỗi máy, không cần tài khoản. Đồng bộ OneDrive mã hóa là tùy chọn.
- **Web (Node + PostgreSQL):** nhiều tài khoản, cookie phiên HttpOnly, dữ liệu lưu trên máy chủ theo chủ sở hữu.

Trợ lý AI là tùy chọn. Trên web, khóa API nằm ở máy chủ và mỗi câu hỏi được gửi riêng lẻ tới nhà cung cấp đang chọn.

## Yêu cầu

- Node.js 26 và npm.
- Để build desktop: Rust stable kèm rustfmt và Tauri CLI. Máy hiện tại có sẵn toolchain trong `.toolchains/` (không thuộc Git); máy khác cần cài Rust trước.

## Windows, Android và web ngoại tuyến

Xem [WorkoutSmart Sync](docs/sync-clients.md) để tải bộ cài và đồng bộ dữ liệu. Bản desktop cũ vẫn lưu hồ sơ riêng.

## Tự host trên laptop Linux hoặc VPS

Xem [Docker Compose, tên miền và cập nhật tự động](docs/self-host.md).

## Chạy bản web

Cần PostgreSQL và biến môi trường `DATABASE_URL` trong tiến trình chạy ứng dụng. Xem [cấu hình và chuyển dữ liệu SQLite](docs/web-multi-user.md). Sau đó nhấn đúp `start.bat` ở gốc dự án để tự cài dependency nếu thiếu, build, khởi động server và mở trình duyệt tại http://127.0.0.1:8080. Hoặc chạy tay:

```powershell
$env:DATABASE_URL = 'postgresql://USER:PASSWORD@localhost:5432/workoutsmart'
npm.cmd ci --prefix backend/web
cd web
npm.cmd ci
npm.cmd run build     # xuất bản build vào web/dist
npm.cmd start         # http://127.0.0.1:8080
```

Triển khai cho nhiều thiết bị, HTTPS reverse proxy và cấp khóa AI được mô tả trong `docs/web-multi-user.md`.

## Phát triển

```powershell
cd web
npm.cmd run dev       # Vite tại http://localhost:5173, API tài khoản chạy cùng tiến trình
```

## Kiểm chứng

Chạy trong `web/`. Với API và E2E, đặt `TEST_DATABASE_URL` trỏ đến PostgreSQL thử nghiệm riêng có quyền tạo schema. Build trước khi chạy test:accounts.

| Lệnh | Nội dung |
| --- | --- |
| `npm.cmd run lint` | ESLint |
| `npm.cmd test` | Jest: domain, store và component |
| `npm.cmd run build` | `tsc -b` và Vite production build |
| `npm.cmd run test:accounts` | API Node: tài khoản, migration và tiêu đề bảo mật của server |
| `npm.cmd run test:e2e` | Chromium trên Vite dev server |
| `npm.cmd run test:e2e:production` | Chromium trên server Node thật với bản build; chạy sau `build` |
| `npm.cmd run test:commercial` | Bộ kiểm tra gói thương mại desktop |

Desktop, chạy từ gốc dự án. Bốn lệnh này dùng toolchain nằm trong `.toolchains/`; máy nào đã có `cargo` trong PATH thì bỏ hai lệnh `$env:` và gọi `cargo` trực tiếp.

```powershell
$env:CARGO_HOME = "$PWD\.toolchains\cargo"
$env:RUSTUP_HOME = "$PWD\.toolchains\rustup"
& .\.toolchains\cargo\bin\cargo.exe fmt --manifest-path web\src-tauri\Cargo.toml --check
& .\.toolchains\cargo\bin\cargo.exe test --manifest-path web\src-tauri\Cargo.toml --locked
```

Để build installer desktop, chạy `cargo tauri build` trong thư mục `web/`.

## Bố cục

| Đường dẫn | Nội dung |
| --- | --- |
| `web/src` | React: `desktop/` adapter Tauri, `account/` bản web, `domain/` nghiệp vụ, `features/` màn hình |
| `web/src-tauri` | Rust và SQLite migration của desktop |
| `web/e2e`, `web/scripts` | Kịch bản Chromium và script phát hành |
| `backend/web` | API Node: tài khoản, phiên, migration, trợ lý AI |
| `backend/src` | Spring Boot V1 legacy; 19 Flyway migration phải được giữ nguyên |
| `specs/`, `docs/ADR/` | Đặc tả EARS và các ADR đã chấp nhận |
| `nhatky.md` | Nhật ký quyết định và bằng chứng kiểm chứng |

Quy tắc làm việc nằm trong `AGENTS.md`.
