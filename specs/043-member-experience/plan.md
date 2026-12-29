# WorkoutSmart trên điện thoại Android

## Cơ sở thiết kế

Tham chiếu ảnh ứng dụng [Fitness22 trên Google Play](https://play.google.com/store/apps/details?id=com.fitness22.workout), gói com.fitness22.workout, hiện hiển thị tên Gymverse: Gym Workout Planner. [Tên mà người dùng cung cấp](https://alternativeto.net/software/gym-workout-trainer-and-tracker/about/) cũng gắn với Fitness22. Đây là đối chiếu ảnh công khai, chưa trải nghiệm trực tiếp mọi thao tác trong ứng dụng mẫu.

- Ảnh 2–3 đặt ngày, khối lượng bài tập, từng dòng bài và hành động bắt đầu theo chiều dọc.
- Ảnh 4–5 nhấn mạnh tiến bộ, mức tạ, số lần và phản hồi nhanh sau hiệp.
- Ảnh 6–7 cho thấy hướng dẫn động tác và tổng kết buổi tập.
- Giữ nền #101010 và xanh ngọc #00d992. Dùng phông chữ và biểu tượng sẵn có của WorkoutSmart. Màu xanh đánh dấu ngày chọn, tiến độ và hành động chính. Dùng thêm chữ, dấu chấm và trạng thái cho trình đọc màn hình.

## Đợt duyệt giao diện điện thoại

1. Khởi động qua SyncApp của Tauri 2. Tạo tài khoản, đăng nhập hoặc dùng ngoại tuyến đều tới được từ màn đầu. Không tự chọn máy chủ khi chưa có cấu hình. Hồ sơ giữ nguyên kiểm tra đầu vào.
2. Hôm nay hiển thị ngay lịch 7 ngày, tên buổi, tổng bài và hiệp cùng danh sách bài. Mỗi dòng cho biết số hiệp, số lần hoặc giây và thời gian nghỉ. Đặt nút bắt đầu hoặc tiếp tục ngay trên thanh dưới. Khi chưa có bài, ưu tiên thêm bài. Nhấn một ngày để mở đúng thứ trong lịch tuần, ghi rõ khác biệt với lịch riêng.
3. Năm đích chạm gồm Hôm nay, Lịch tập, Thực đơn, Trợ lý AI và Thêm. Mục Thêm chứa kho, lịch sử, thống kê, hồ sơ và cài đặt. Gói thao tác tạo bài, bộ lọc và nhập tệp để dễ tìm bài có sẵn.
4. Đang tập hiển thị tiến độ hiệp. Nút tăng giảm nằm sát chỉ số. Giữ nhập trực tiếp, tùy chọn nâng cao, nghỉ, đổi bài, lịch sử và AI. Không tự ghi hiệp hoặc tự xác nhận sửa lịch.
5. Thực đơn ưu tiên ngày, tổng dinh dưỡng rồi bữa ăn. Chat mở toàn màn hình với bộ chọn mô hình ở khung nhập và vùng tin nhắn cuộn độc lập. Giữ cách cấp quyền dữ liệu hiện có.

## Kiểm tra và đợt tiếp theo

- Kiểm tra giao diện Tauri với cầu nối giả lập, không phụ thuộc tài khoản thật. Tạo hồ sơ, mở kho trống, thêm bài, đổi ngày, ghi hiệp, xem lại, mở thực đơn và AI. Kiểm tra tràn ngang ở 360, 390 và 412. Mục tiêu vùng chạm 48 px, nút chính không bị che. Giữ nguyên luồng web và desktop.
- Sau khi duyệt mới đóng gói APK thử nghiệm. Kiểm tra trên thiết bị thật với bàn phím tiếng Việt, cử chỉ trở về, thanh hệ thống, đổi hướng, khóa màn hình lúc nghỉ, chế độ máy bay và đồng bộ lại.
- Đợt kế tiếp sau phản hồi tập trung vào hình động tác có quyền sử dụng, mức tạ lần gần nhất ngay trước buổi và tổng kết nhóm cơ. Chỉ tính từ nhật ký thật. Không suy diễn thành tích khi chưa có dữ liệu.

## Đối chiếu ảnh điện thoại do người dùng gửi

| Ảnh mẫu | Vị trí trong app Android | Dữ liệu và tương tác |
| --- | --- | --- |
| Chương trình theo tuần | Lịch tập → Lộ trình | Xem tuần hiện tại và ba tuần sau. Mở từng tuần để xem bài. Dùng lịch mặc định, chiến dịch đang chạy và ngoại lệ, chưa dự báo chiến dịch đang chờ. |
| Thẻ ghi hiệp | Hôm nay → Bắt đầu tập | Tăng giảm số lần, thời lượng và tạ. Chỉ lưu khi xác nhận. Đồ thị thể hiện mức tạ cao nhất theo tối đa tám buổi đã hoàn thành có bài đó. Cần hai điểm mới vẽ đường. |
| Chọn nhóm cơ | Thêm → Kho bài tập → Nhóm cơ | Sơ đồ minh họa để lọc theo tên nhóm cơ. Các tên thường gặp có điểm chọn, mọi nhãn tự đặt đều chọn được bằng chữ. Không dùng để chẩn đoán. |

Để kiểm thử từ thư mục web sau khi build, chạy `node scripts/test-android-ui.mjs`. Có thể đặt EDGE_TEST=1 để dùng Edge và ANDROID_UI_SHOTS để lưu ảnh. Bài thử dùng dữ liệu tổng hợp trong bộ nhớ và chặn mạng ngoài.
