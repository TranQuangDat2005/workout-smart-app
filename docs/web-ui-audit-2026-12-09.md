# Rà trải nghiệm WorkoutSmart Web ngày 09/12/2026

Dùng tài khoản và dữ liệu giả trên Chromium. Mở từng mục trong điều hướng web, chạy các hành trình có dữ liệu và kiểm tra tràn ngang ở 360, 800 và 1.000 px. Xem ảnh ở 360 và 1.000 px. Kiểm tra accessibility tự động bằng axe ở các hành trình chính.

| Màn hình | Thao tác đã kiểm tra |
| --- | --- |
| Tài khoản và hồ sơ | Đăng ký, đăng nhập lại trên trình duyệt thứ hai, đăng xuất, đổi tài khoản, tạo hồ sơ, hủy sửa rồi mở lại |
| Hôm nay | Từ lịch trống mở lịch tuần. Từ lịch có bài mở buổi tập |
| Lịch tập | Đổi ngày, thêm bài, kiểm tra lưu lại khi tải trang. Nhập tên chiến dịch chỉ có khoảng trắng, tạo chiến dịch hợp lệ, hủy chiến dịch đang chờ |
| Kho bài tập | Tạo bài tùy chỉnh, dùng trong lịch. Kiểm tra khoảng cách các nhãn bộ lọc ở 360 và 1.280 px |
| Buổi tập và lịch sử | Ghi hiệp với số lần, tạ, RPE/RIR và mức đau. Kết thúc, xem lại dữ liệu sau tải trang. Từ lịch sử trống quay về Hôm nay |
| Dữ liệu thực phẩm | Tạo thực phẩm có thành phần dinh dưỡng và dùng trong kho. Chọn CSV, xem trước rồi xác nhận nhập |
| Kho thực phẩm | Nhập kho, xem lượng còn lại sau ghi bữa ăn, kiểm tra khoảng cách thẻ kho trống và form |
| Thực đơn | Lưu mục tiêu, lên kế hoạch, đánh dấu đã ăn, hoàn tác, sửa lượng và kiểm tra dữ liệu sau tải lại |
| Thống kê | Mở trang khi chưa có dữ liệu và đổi sang khoảng ngày tùy chỉnh |
| Trợ lý AI và Cài đặt | Xem trước và xác nhận đề xuất ngoại tuyến. Mở/đóng panel trên màn hẹp. Chọn Groq, gặp lỗi giới hạn, thử lại thành công với phản hồi mô phỏng. Kiểm tra trạng thái cấu hình và giới hạn tính năng desktop |

## Các lỗi đã sửa

- Lịch sử trống có hướng dẫn và đường về Hôm nay. Hủy sửa hồ sơ bỏ bản nháp.
- Tên chiến dịch không hợp lệ hiện lỗi trong trang. Bản nháp và hộp chọn bài được giữ nếu máy chủ từ chối lưu. Thao tác trợ lý chỉ báo áp dụng khi lưu thành công.
- Kho trống và form điều chỉnh tồn kho có khoảng cách theo màn hình. Nút đăng xuất dùng kiểu nút chuẩn. Menu di động trả focus khi chọn mục. Nhãn trạng thái web ghi dữ liệu tài khoản.
- Trợ lý giữ câu hỏi khi Groq lỗi, báo trước việc gửi câu hỏi ra ngoài, và bỏ trường chọn model trống trên web.

## Phạm vi xác minh

### Lượt rà luồng chọn nhà cung cấp

Điểm vướng là Cài đặt chỉ mô tả khả năng kết nối nhưng thiếu hành động để bắt đầu. Cài đặt nay hiển thị trạng thái từng dịch vụ và nút **Mở Trợ lý AI**. Hai mục Nhà cung cấp AI và Đồng bộ thiết bị dùng cùng cấp tiêu đề. Trợ lý mặc định ngoại tuyến, chỉ cho chọn dịch vụ đã được cấp khóa, nêu bên nhận trước khi gửi và ghi tên dịch vụ trên phản hồi. Khi dịch vụ báo lỗi, câu hỏi trở lại ô nhập để đổi dịch vụ hoặc chọn ngoại tuyến. Ứng dụng giữ lựa chọn trong phiên mở panel, nên mỗi lần mở panel đều bắt đầu ngoại tuyến.

Kịch bản kiểm tra ở 390 và 1.280 px gồm mở Cài đặt, xem dịch vụ đã cấp khóa và chưa cấp khóa, mở Trợ lý, gửi qua Groq, đổi sang Gemini khi gặp giới hạn, rồi tiếp tục ngoại tuyến. Bài kiểm thử backend kiểm tra thêm định tuyến OpenAI và OpenRouter với phản hồi giả lập.

Ảnh chụp nằm trong `web/test-results` sau khi chạy Playwright. Kiểm tra này bao phủ từng màn hình web đang hiện trong điều hướng và các hành trình ghi dữ liệu ở trên. Nhập XLSX, OneDrive, đính kèm media Tauri và thao tác trên điện thoại thật chưa được kiểm tra đầu cuối trong đợt này. Kiểm thử AI dùng phản hồi mô phỏng. Muốn kiểm tra mạng thật cần cấp khóa cho backend bằng kho bí mật. Môi trường được kiểm tra là bản demo trên localhost.
