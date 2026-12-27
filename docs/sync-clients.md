# WorkoutSmart Sync cho Windows, Android và web

## Cài và kết nối

1. Triển khai API cùng web theo [hướng dẫn tự host](self-host.md). Kiểm tra tên miền HTTPS của chính bạn trên trình duyệt. API phải trả JSON tại /api/account/state. Nếu đang dùng Cloudflare Access yêu cầu đăng nhập HTML, ứng dụng native không thể đi qua màn hình đó.
2. Mở [Actions → WorkoutSmart EXE and APK](https://github.com/TranQuangDat2005/workout-smart-app/actions/workflows/clients.yml), chọn lần chạy thành công của nhánh hoặc tag và tải artifact Windows hoặc Android. Giải nén trước khi cài. So sánh SHA-256 với tệp đi kèm. Bộ cài Windows chưa ký Authenticode. Bản Android dành cho điện thoại ARM64 và ARMv7.
3. Mở **WorkoutSmart Sync**. Chọn **Dùng offline trước** hoặc nhập địa chỉ HTTPS, ví dụ `https://fit.example.com`, cùng email và mật khẩu của tài khoản web. Chỉ nhập thông tin trên máy chủ bạn tin cậy. Có thể đăng ký trực tiếp.
4. Để bật offline ở trình duyệt, đăng nhập và chọn **Bật ngoại tuyến**. Chờ hiển thị **Đã đồng bộ** trước khi ngắt mạng. Chức năng này dùng bản build production qua HTTPS hoặc localhost. Mỗi trình duyệt có kho riêng.
5. Kiểm tra bằng cách tắt mạng, sửa hồ sơ rồi đóng và mở lại ứng dụng. Kết nối mạng và mở ứng dụng để đồng bộ. Khi thấy **Tải lại**, lưu ý thay đổi chưa lưu trên màn hình trước khi bấm. Trên web chưa bật ngoại tuyến, tải lại trang để đọc dữ liệu mới.

## Dữ liệu và giới hạn

- Ứng dụng mới có định danh `com.workoutsmart.sync`. Bản Windows cũ `com.workoutsmart.desktop` vẫn độc lập, giữ nguyên SQLite và OneDrive. Không tự động nhập dữ liệu của ứng dụng cũ.
- Windows và Android dùng SQLite trong thư mục dữ liệu của ứng dụng. Trình duyệt dùng IndexedDB và Service Worker chỉ lưu giao diện. Bản sao offline và phiên trên ứng dụng native không được mã hóa riêng. Chỉ bật trên thiết bị riêng có khóa màn hình và mã hóa ổ đĩa. Không lưu mật khẩu tài khoản. Nếu dùng khóa AI cá nhân, khóa ở bộ nhớ cục bộ của thiết bị.
- Mỗi bản cài giữ một hồ sơ. Phiên đăng nhập có thể hết hạn, khi đó dữ liệu vẫn chỉnh sửa được và bạn cần đăng nhập lại cùng tài khoản để đồng bộ. Nút **Xóa bản trên máy** xóa bản sao cục bộ, không xóa tài khoản trên web. Đợi đồng bộ trước khi xóa dữ liệu trình duyệt, gỡ ứng dụng hoặc đổi điện thoại.
- Lưu trước trên máy rồi gửi lên web khi đang chạy, sau khi chỉnh sửa, khi có mạng, khi trở lại ứng dụng và định kỳ 30 giây. Nút **Đồng bộ** thử ngay. Không có tiến trình chạy nền khi ứng dụng đã đóng. Đăng nhập lần đầu và AI trực tuyến cần mạng.
- Đồng bộ theo tài liệu như hồ sơ, lịch tập, buổi tập, dinh dưỡng và kho thực phẩm. Hai tài liệu khác nhau được hợp nhất. Nếu hai thiết bị sửa cùng tài liệu, chọn bản máy hoặc web cho toàn bộ mục xung đột. Hai buổi tập khác nhau có thể nằm trong cùng tài liệu. Không có hợp nhất từng trường. Media riêng của bản desktop cũ và khóa API không được đồng bộ. API giới hạn dữ liệu tài khoản ở 8 MiB.

## CI và ký ứng dụng

Workflow `.github/workflows/clients.yml` kiểm tra web và đồng bộ với PostgreSQL, sau đó build song song Windows NSIS và Android bằng Tauri 2. Các push vào main, feature/intelligent-pt-nutrition, pull request, tag v* và chạy thủ công đều tạo artifact khi thành công. Thời gian lưu 14 ngày.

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
