# WorkoutSmart cho Windows, Android và web

## Cài và kết nối

1. Triển khai API cùng web theo [hướng dẫn tự host](self-host.md). Kiểm tra tên miền HTTPS của chính bạn trên trình duyệt. API phải trả JSON tại /api/account/state. Nếu đang dùng Cloudflare Access yêu cầu đăng nhập HTML, ứng dụng native không thể đi qua màn hình đó.
2. Mở [Actions → WorkoutSmart EXE and APK](https://github.com/TranQuangDat2005/workout-smart-app/actions/workflows/clients.yml), chọn lần chạy thành công của nhánh hoặc tag và tải artifact Windows hoặc Android. Giải nén trước khi cài. So sánh SHA-256 với tệp đi kèm. Bộ cài Windows chưa ký Authenticode. Bản Android dành cho điện thoại ARM64 và ARMv7.
3. Chủ dịch vụ [cấu hình máy chủ](saas-clients.md). Thành viên đăng nhập hoặc tạo tài khoản trên app. Dữ liệu được lưu qua API. Nếu thay đổi trên thiết bị khác, tải lại để xem dữ liệu mới. Trước khi cài bản mới, hãy đồng bộ dữ liệu ngoại tuyến còn trên thiết bị bằng bản cũ.

## CI và ký ứng dụng

Workflow `.github/workflows/clients.yml` kiểm tra đăng nhập và dữ liệu web trên PostgreSQL, sau đó build song song Windows NSIS và Android bằng Tauri 2. Các push vào main, feature/intelligent-pt-nutrition, pull request, tag v* và chạy thủ công đều tạo artifact khi thành công. Thời gian lưu 14 ngày.

**APK preview** dùng khóa thử riêng từng lần chạy. Android có thể yêu cầu gỡ bản preview trước khi cài bản mới. Hãy đồng bộ xong trước vì gỡ app sẽ mất dữ liệu trên thiết bị.

**APK release** chỉ ký bằng khóa lâu dài trên tag v*. Tạo keystore ngoài repo, sao lưu an toàn và giữ nguyên khóa qua các lần cập nhật. Ví dụ trên Linux có JDK

```bash
umask 077
keytool -genkeypair -keystore /duong-dan-rieng/workoutsmart.p12 -storetype PKCS12 \
  -alias workoutsmart -keyalg RSA -keysize 3072 -validity 10000
base64 -w 0 /duong-dan-rieng/workoutsmart.p12 > /duong-dan-rieng/workoutsmart.base64
```

Bảo vệ quyền tạo tag v*. Trong Settings → Secrets and variables → Actions, tạo bốn repository secrets.

| Secret | Nội dung |
| --- | --- |
| ANDROID_KEYSTORE_BASE64 | Nội dung tệp base64, không đưa vào Git |
| ANDROID_KEY_ALIAS | workoutsmart |
| ANDROID_STORE_PASSWORD | Mật khẩu keystore |
| ANDROID_KEY_PASSWORD | Mật khẩu khóa, thường cùng mật khẩu keystore PKCS12 |

Trước mỗi release, tăng version ở clients/src-tauri/tauri.conf.json và Cargo.toml, cập nhật Cargo.lock, rồi tạo tag v tương ứng. Nếu thiếu secret, bước ký release sẽ dừng. Các bản preview không cần secret. Không dùng khóa preview để phân phối chính thức.

## Build thủ công

Dùng Node 26, Rust stable, [prerequisites của Tauri](https://v2.tauri.app/start/prerequisites/) và Tauri CLI 2.12.6. Từ gốc repo

```sh
npm ci --prefix web
npm --prefix web run build
npm install -g @tauri-apps/cli@2.12.6
cd clients
tauri build --ci --bundles nsis
```

Lệnh cuối chạy trên Windows có MSVC và Windows SDK. Với Android, làm theo các bước SDK, NDK, init, prepare và build trong workflow. Thư mục gen/android được tạo lại, chỉ sửa nguồn trong clients và prepare-android.mjs.
