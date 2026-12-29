# WorkoutSmart SaaS

Xem [thiết lập gói, hạn mức token, kho kiến thức và payOS](workoutsmart-ai-billing.md) cho Feature 042.

## Khởi tạo trên máy chủ

Compose bật WORKOUTSMART_SAAS=1 theo mặc định. Khi chạy Node trực tiếp, đặt biến này trên máy chủ. Dùng PostgreSQL riêng cho ứng dụng và sao lưu trước khi nâng cấp. Migration 0003 giữ nguyên dữ liệu và quyền thành viên của các tài khoản đã có. Không có tài khoản mặc định hay cơ chế cấp quyền cho người đăng ký đầu tiên.

Tạo khóa chủ một lần bằng `openssl rand -hex 32` trong terminal riêng. Đặt kết quả 64 chữ số hex vào WORKOUTSMART_AI_MASTER_KEY trong tệp .env của máy chủ, quyền đọc chỉ cho người vận hành. Giữ bản sao riêng ngoài bản sao lưu PostgreSQL. Không đưa vào mã nguồn, biến VITE hay image. Đổi hoặc mất khóa chủ khiến các khóa dịch vụ đã lưu không đọc được. Có thể nhập lại khóa từng dịch vụ bằng trang quản trị.

Sau khi cài đặt theo [hướng dẫn tự host](self-host.md), chạy trên máy chủ với mã đã cập nhật.

```bash
docker compose up -d --build --wait
docker compose exec app node create-admin.mjs owner@example.com
```

Thay email ví dụ bằng địa chỉ riêng chưa được đăng ký. Lệnh tạo một quản trị viên mới, in mật khẩu ngẫu nhiên một lần trong terminal tương tác. Lưu mật khẩu vào trình quản lý mật khẩu. Lệnh không nâng quyền tài khoản có sẵn. Biến ADMIN_PASSWORD dùng cho PostgreSQL của Compose, không dùng để đăng nhập web.

Dùng tên miền HTTPS đã thiết lập, mở đường dẫn /#admin và đăng nhập. Chỉ dùng tài khoản quản trị trên thiết bị riêng. Không bật đồng bộ ngoại tuyến cho tài khoản quản trị. Để kiểm tra trải nghiệm thành viên song song, mở trang gốc trong cửa sổ riêng tư khác.

## Cấp AI cho thành viên

1. Trong Dịch vụ AI, chọn Cấu hình cho Google Gemini, Groq, OpenAI hoặc OpenRouter. Cũng có thể thêm endpoint HTTPS công khai tương thích OpenAI Chat Completions với Bearer, nhập URL hoặc tệp OpenAPI 3 JSON. Chỉ dùng máy chủ tin cậy, hỗ trợ IPv4 công khai trên cổng 443. Xác minh đúng tên miền trước khi nhập khóa.
2. Nhập khóa và một hoặc nhiều mã model theo nhà cung cấp, mỗi dòng một mã. Chọn bật dịch vụ, đặt model mặc định rồi lưu. Khóa do quản trị viên nhập được mã hóa trong PostgreSQL. Với bốn dịch vụ tích hợp có thể cấp qua biến môi trường. Xóa khóa đã lưu sẽ quay về khóa môi trường nếu có. Để ngừng cấp AI, tắt dịch vụ hoặc đặt hạn mức tổng bằng 0.
3. Nhấn Thử AI để gửi một câu kiểm tra cố định không chứa hồ sơ. Thao tác dùng một lượt của tài khoản quản trị, có thể phát sinh chi phí. Lưu cấu hình không tự gọi model. Cần chọn model hỗ trợ định dạng của dịch vụ. Không tự chuyển dữ liệu sang nhà cung cấp khác khi có lỗi.
4. Mở Hạn mức để điều chỉnh mức mặc định và tổng ngày. Mặc định là 20 lượt mỗi tài khoản, 200 lượt toàn hệ thống. Hệ thống tính lượt khi chấp nhận yêu cầu trước khi gọi dịch vụ, kể cả khi phía dịch vụ lỗi. Ngày mới bắt đầu lúc 00:00 UTC, tức 07:00 giờ Việt Nam. Lượt gọi không phải số token hoặc chi phí. Nên đặt ngân sách trực tiếp ở nhà cung cấp.
5. Thành viên → Quản lý cho phép đặt hạn mức riêng, 0 để tắt hoặc xóa giá trị để theo mặc định. Khóa tài khoản thu hồi các phiên máy chủ. Dữ liệu ngoại tuyến đã tải trước đó vẫn còn trên thiết bị. Mở khóa yêu cầu đăng nhập lại.

Đăng ký công khai chưa xác minh email. Trước khi mở rộng, nên giới hạn đăng ký ở proxy, theo dõi chi phí và theo dõi số lượt toàn dịch vụ. Thống kê hiển thị 7 ngày gần nhất. Trang quản trị không liệt kê hồ sơ tập luyện hoặc tin nhắn.

## Kiểm thử

Dùng TEST_DATABASE_URL trỏ đến PostgreSQL thử nghiệm riêng. Chạy `npm run test:accounts` trong web để kiểm tra phân quyền, migration, khóa tài khoản và tranh chấp hạn mức. Các kiểm thử mô phỏng phản hồi model. Chạy `npm test -- --runInBand` để kiểm tra giao diện.
