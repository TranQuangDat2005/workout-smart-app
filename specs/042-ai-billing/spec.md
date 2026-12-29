# 042 — WorkoutSmart AI, kho kiến thức và gói dịch vụ

Mở rộng 040 theo yêu cầu chủ ứng dụng, chỉ khi bật SaaS. Không phát hành trước khi duyệt.

- Khi quản trị viên thêm dịch vụ, cho phép chọn mẫu VILAO hoặc nhập endpoint HTTPS công khai tương thích OpenAI Chat Completions, khóa và model. Khi đổi đích phải nhập lại khóa, xác thực địa chỉ lúc gửi và giữ quyền chọn của thành viên. Khi đổi gói hoặc hết hạn, máy chủ phải kiểm tra lại model và hạn mức trên từng yêu cầu.
- Khi quản trị viên bật tài liệu, AI được truy xuất đoạn liên quan bằng tìm kiếm tiếng Việt cho từng câu hỏi. Tách tài liệu tham khảo khỏi lệnh, không đưa vào kho dữ liệu riêng của thành viên, giữ yêu cầu xác nhận chỉnh sửa.
- Khi quản trị viên chỉnh gói, cho phép đặt tên, giá VND, thời hạn, ẩn bán, chọn model và giới hạn ngày, tháng và số token đầu ra. Khi gói hết hạn dùng gói miễn phí. Khi gia hạn cùng gói, nối tiếp thời gian còn lại. Giới hạn riêng của thành viên được ưu tiên so với số lượt ngày của gói.
- Khi mua, máy chủ chốt giá, thời hạn và mã đơn. Khi nhận thông báo từ payOS phải kiểm tra chữ ký, thành công, mã đơn, mã liên kết, loại tiền và số tiền. Chỉ cấp quyền một lần trong giao dịch. Không cấp từ tham số trang quay về. Mã hóa thông tin kết nối. Phân biệt rõ tắt, thử nghiệm và thu thật. Chỉ Admin duyệt đơn thử và cấp thủ công. Không tự động thu định kỳ.
- Khi thử, kiểm tra trên schema riêng, API giả lập, Edge di động và máy tính. Không dùng khóa thật của chủ tài khoản hoặc đưa khóa vào kho mã.
