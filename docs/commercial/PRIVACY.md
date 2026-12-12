# Thông báo quyền riêng tư — WorkoutSmartApp 2.5.2

Cập nhật: 22/11/2026

WorkoutSmartApp là ứng dụng desktop local-first, không yêu cầu tài khoản WorkoutSmartApp và không tích hợp telemetry/analytics trong release này.

## Dữ liệu lưu trên máy

Hồ sơ cá nhân, lịch tập, lịch sử buổi tập, body metrics, dữ liệu dinh dưỡng/pantry, cấu hình không bí mật và lịch sử hội thoại được lưu trong SQLite thuộc thư mục app data của Windows. Media custom do người dùng chọn được lưu local. Gỡ cài đặt có thể không tự xóa app data; hãy sao lưu hoặc xóa dữ liệu theo nhu cầu trước/sau uninstall.

API key của LLM provider và khóa sync được lưu bằng Windows Credential Manager, không lưu plaintext trong SQLite hoặc browser storage. Bản sao database không bao gồm các secret này.

## Kết nối tùy chọn

- Khi bạn chủ động cấu hình và gọi LLM provider, prompt/context cần thiết được gửi trực tiếp tới endpoint đã chọn. Provider có thể xử lý/lưu dữ liệu theo điều khoản riêng của họ. WorkoutSmartApp không kiểm soát chính sách của provider.
- Khi bạn chủ động bật sync, bản ghi domain được mã hóa trước khi ghi vào thư mục OneDrive đã chọn. OneDrive vẫn có thể thấy metadata như tên file, kích thước, thời điểm và nhịp thay đổi; Microsoft xử lý metadata theo điều khoản riêng.
- Chức năng cốt lõi vẫn hoạt động offline khi không dùng AI remote hoặc sync.

## Không thu thập tập trung

Release này không có server tài khoản WorkoutSmartApp, quảng cáo, tracking pixel hoặc cơ sở dữ liệu khách hàng trong runtime. Kênh bán hàng có thể xử lý thông tin thanh toán/bằng chứng mua hàng theo chính sách riêng của kênh đó.

## Kiểm soát của người dùng

Bạn có thể không cấu hình provider/sync, xóa provider key trong Settings, xóa thread và xóa dữ liệu local bằng cách gỡ app rồi xóa app data còn lại. Trước khi gửi thông tin support, hãy loại bỏ API key, recovery phrase và dữ liệu sức khỏe không cần thiết.

Thông báo này mô tả release 2.5.3. Publisher cần bổ sung kênh liên hệ và rà soát nghĩa vụ pháp lý cụ thể trước khi bán tại từng thị trường.
