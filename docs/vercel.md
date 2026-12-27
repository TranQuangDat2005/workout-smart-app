# Đưa WorkoutSmart lên Vercel bằng GitHub Actions

Workflow `.github/workflows/vercel.yml` chạy kiểm thử tài khoản, Jest và build TypeScript/Vite với Node.js 26. Pull request chỉ chạy CI. Sau khi bật CD, push lên `feature/intelligent-pt-nutrition` tạo Preview. Push lên `main` tạo bản Production tạm, kiểm tra trang chủ và API rồi mới gán tên miền. Mỗi nhánh phải chứa workflow. Các nhánh khác không được deploy.

CI tự tạo PostgreSQL 17 tạm để kiểm thử. Không truyền DATABASE_URL thật vào workflow hay Vite.

## 1. Chuẩn bị API

Chạy backend Node.js 26 trên máy chủ có HTTPS và kết nối đến PostgreSQL. Từ thư mục gốc dự án, ví dụ với Linux và reverse proxy trên cùng máy, dùng lệnh sau.

```sh
npm ci --prefix backend/web
HOST=127.0.0.1 PORT=8080 WORKOUTSMART_HTTPS=1 \
node backend/web/start.mjs --api-only
```

Cấp `DATABASE_URL` qua biến môi trường riêng của máy chủ API trước khi chạy lệnh. Cấu hình sao lưu PostgreSQL và chuyển tiếp HTTPS đến cổng 8080. Xem [hướng dẫn máy chủ](web-multi-user.md) trước khi cấu hình proxy tin cậy. Tách dữ liệu Preview và Production. Lưu khóa AI của máy chủ tại backend.

Kiểm tra `curl -i https://api.example.com/api/account/state` với tên miền thật. Khi không gửi cookie, API phải trả HTTP 401 cùng JSON có trường `error`. Vercel chuyển tiếp các yêu cầu tài khoản, cookie và khóa AI do người dùng cung cấp đến máy chủ này. Chỉ dùng địa chỉ HTTPS do bạn kiểm soát.

## 2. Cấu hình GitHub và Vercel

1. Tạo dự án Vercel với Root Directory ở gốc, preset Other. Tắt tự triển khai qua Git của Vercel để tránh phát hành trùng hoặc bỏ qua kiểm thử. Actions gửi trực tiếp bản build qua Build Output API v3.
2. Trong GitHub Settings → Environments, tạo `preview` chỉ cho nhánh `feature/intelligent-pt-nutrition` và `production` chỉ cho `main`. Bảo vệ hai nhánh và yêu cầu người duyệt trước khi cấp quyền triển khai, đặc biệt với Production.
3. Khai báo các giá trị sau trong từng Environment.

| Loại | Tên | Giá trị |
| --- | --- | --- |
| Secret | VERCEL_TOKEN | Token Vercel có quyền triển khai trong team đích |
| Secret | VERCEL_AUTOMATION_BYPASS_SECRET | Bắt buộc khi Vercel bật Deployment Protection cho URL kiểm thử |
| Variable | VERCEL_ORG_ID | Team ID của Vercel |
| Variable | VERCEL_PROJECT_ID | Project ID của Vercel |
| Variable | WORKOUTSMART_API_ORIGIN | Ví dụ `https://api.example.com`, không có đường dẫn hoặc dấu / cuối |

4. Trong Settings → Secrets and variables → Actions → Variables, đặt **Repository variable** `VERCEL_ENABLED` bằng `true` sau khi cấu hình xong. Nếu thiếu biến này, chỉ CI chạy. Không đưa token vào Git.
5. Push lên nhánh Preview và xem URL ở Actions → WorkoutSmart CI and Vercel → deploy. Thử đăng ký, đăng nhập và tải lại dữ liệu bằng tài khoản thử trước khi đưa workflow vào main. Nếu cần chạy lại sau khi bật CD, push commit mới hoặc dùng Run workflow khi workflow đã có trên nhánh mặc định.

Nếu kiểm tra sau khi tải lên thất bại, bản Production mới chưa được gán tên miền. Xem log bước kiểm tra API và cấu hình Deployment Protection. Có thể tạm dừng CD bằng cách đặt VERCEL_ENABLED thành false.
