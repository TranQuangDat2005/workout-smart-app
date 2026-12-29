# 040 — WorkoutSmart SaaS và quản trị dịch vụ

Yêu cầu bổ sung của chủ sản phẩm cho chế độ SaaS, mở rộng 038 và 039. Chế độ tự quản cũ vẫn có thể chạy riêng.

- Khi bật SaaS, đăng ký tạo thành viên, không thể yêu cầu quyền quản trị từ trình duyệt. Chủ máy chủ tạo tài khoản quản trị riêng qua CLI. Chỉ quản trị viên đã đăng nhập mới được xem thống kê, thay cấu hình hoặc khóa thành viên. Khi khóa phải thu hồi các phiên. Không công khai tài liệu tập, nội dung chat hoặc khóa qua trang quản trị.
- Khi người dùng đăng ký, ứng dụng phải yêu cầu hoàn tất hồ sơ trước khi vào không gian tập và dùng model do chủ dịch vụ cấp. Không yêu cầu khóa, địa chỉ AI hoặc thao tác kết nối của thành viên. Chọn nhóm dữ liệu, xem trước và xác nhận theo 039. Nếu không có dịch vụ, hiển thị trạng thái ngoại tuyến rõ ràng.
- Khi quản trị viên lưu dịch vụ, máy chủ kiểm tra endpoint, model và bảo vệ khóa bằng khóa chủ bên ngoài PostgreSQL. Có thể thêm nhiều model, bật tắt, đổi mặc định hoặc gỡ dịch vụ. Không gửi lại khóa. Khi đổi endpoint không tái sử dụng khóa cũ. Khi đổi cấu hình, phiên cũ không tự chuyển dữ liệu đến nhà cung cấp mới.
- Khi gọi AI, máy chủ kiểm tra tài khoản, hạn mức riêng hoặc mặc định, và tổng lượt ngày UTC trong giao dịch. Tính lượt khi chuyển yêu cầu kể cả khi phía AI lỗi. Trang quản trị có thống kê 7 ngày, tìm kiếm tài khoản, khóa/mở và tùy chỉnh hạn mức, không tự chuyển sang dịch vụ khác.
- Trước khi đóng gói, kiểm tra API với PostgreSQL riêng, đăng ký và giao diện trên máy tính và màn hình nhỏ. Không dùng khóa thật tự động.
- Khi hồ sơ mới hoặc hồ sơ cũ thiếu tên, mục tiêu, tuổi nguyên 10–120, giới tính sinh học, chiều cao 100–250 cm, cân nặng 20–500 kg hoặc mức vận động hợp lệ, ứng dụng phải hiển thị các trường cần nhập, giữ dữ liệu có sẵn và ngăn bỏ qua. Chiều cao và cân nặng cho phép một chữ số thập phân. Không tạo hồ sơ giả khi đăng ký.
- Khi lưu hoặc sửa, ứng dụng và API phải từ chối trường bắt buộc trống, null, sai kiểu, sai giới hạn hoặc giá trị ngoài danh sách. Khi thành viên chưa hoàn tất hồ sơ, SaaS phải từ chối ghi dữ liệu tập và gọi AI cho đến khi bổ sung. Việc quản trị dịch vụ không yêu cầu hồ sơ tập luyện.
