# Feature 039 — Nhà cung cấp AI cho web

- Khi vận hành cấp khóa Groq, OpenAI, Google Gemini hoặc OpenRouter từ kho bí mật, hệ thống PHẢI báo trạng thái cấu hình tương ứng. Web PHẢI cho phép chọn ngoại tuyến hoặc một nhà cung cấp đã cấu hình. Ngoại tuyến PHẢI là mặc định mỗi lần mở Trợ lý.
- Khi người dùng chọn dịch vụ và bấm gửi, hệ thống PHẢI chỉ chuyển câu hỏi hiện tại và hướng dẫn hệ thống đến endpoint được định trước của đúng dịch vụ. Giao diện PHẢI nêu bên nhận trước khi gửi.
- Khi khóa thiếu hoặc nhà cung cấp lỗi, hệ thống PHẢI mô tả vấn đề, giữ câu hỏi và cho phép chọn lại dịch vụ hoặc ngoại tuyến. Hệ thống chỉ PHẢI báo khóa đã cấu hình, không suy diễn rằng kết nối đã được kiểm tra. NẾU nhà cung cấp từ chối khóa, hệ thống PHẢI báo để người dùng kiểm tra khóa mà không tiết lộ khóa.
- Khi nhận yêu cầu từ phiên web, máy chủ PHẢI xác thực tài khoản, chỉ nhận định danh nhà cung cấp đã biết và giữ hạn mức dùng chung. Khi người dùng đã cấp khóa của mình, trình duyệt PHẢI gửi kèm khóa đó và máy chủ PHẢI dùng nó cho đúng yêu cầu đó; khi chưa có, máy chủ PHẢI dùng khóa do vận hành cấp qua biến môi trường. Máy chủ KHÔNG ĐƯỢC ghi khóa vào SQLite, log hoặc phản hồi.
- Khi người dùng cấp khóa trong Cài đặt trên web, hệ thống PHẢI lưu khóa trong localStorage của trình duyệt theo đúng tài khoản, nhập ở chế độ chỉ ghi, cho xóa khóa và không bao giờ hiển thị lại khóa. NẾU khóa có khoảng trắng, ký tự điều khiển, ký tự không phải ASCII in được, hoặc dài ngoài 8 đến 512 ký tự, hệ thống PHẢI từ chối ở cả trình duyệt và máy chủ. Khóa của người dùng KHÔNG ĐƯỢC đồng bộ sang thiết bị khác.
- Khi người dùng đã lưu khóa của mình cho một dịch vụ, dịch vụ đó PHẢI xuất hiện trong Chế độ trả lời kể cả khi máy chủ chưa cấp khóa, và khóa của người dùng PHẢI được ưu tiên trước khóa của máy chủ.
- Khi nhà cung cấp trả lời, ứng dụng PHẢI hiển thị văn bản và nguồn. LLM không được thay dữ liệu, gọi công cụ hoặc trở thành nguồn canonical cho mục tiêu dinh dưỡng và luyện tập.
- Khi kiểm tra bản web, PHẢI kiểm tra đường đi Cài đặt → Trợ lý, chọn dịch vụ, gửi, lỗi, đổi dịch vụ và kiểm tra ngoại tuyến ở Chromium desktop/mobile.

### Trợ lý theo dữ liệu được chọn
- Khi chưa bật quyền, web và ứng dụng đồng bộ chỉ gửi câu hỏi. Khi người dùng chọn nhóm, ứng dụng chỉ đính kèm bản tóm tắt của nhóm đã chọn cho nhà cung cấp đang hiển thị. Không gửi tên hồ sơ, email, mã nội bộ hoặc toàn bộ lịch sử cho mô hình.
- Khi nhà cung cấp đề xuất thao tác, ứng dụng phải kiểm tra phạm vi, trường cho phép, giá trị, trạng thái gốc và hiển thị thay đổi trước khi lưu. Mỗi lần có thể sửa nhiều đối tượng sau khi xem trước cả nhóm. Nếu người dùng hủy hoặc dữ liệu thay đổi, ứng dụng không được ghi đề xuất cũ.
- Khi hiển thị phản hồi Markdown, ứng dụng phải giữ định dạng danh sách, chữ đậm và mã, không thực thi HTML hay tự tải ảnh từ xa.

### Lịch trọn tuần, sửa theo nhóm và nhà cung cấp tùy chỉnh
- Khi người dùng yêu cầu lập tuần, trợ lý phải tạo đề xuất từ các nhóm dữ liệu được bật. Lịch phải đủ thứ hai đến chủ nhật, chỉ tham chiếu bài đang hoạt động và hiển thị cả ngày nghỉ. Khi xác nhận một lần, ứng dụng thay lịch tuần mặc định, không sửa buổi đang tập, lịch sử, chiến dịch hay ngoại lệ.
- Khi một thao tác trong nhóm không hợp lệ hoặc trạng thái gốc đã thay đổi, ứng dụng phải từ chối toàn nhóm. Khi xác nhận, các tài liệu bị ảnh hưởng phải được lưu cùng một lần ghi.
- Khi chọn API tùy chỉnh, người dùng có thể nhập địa chỉ HTTPS, tên model, khóa riêng theo phiên hoặc nhập mô tả OpenAPI 3 JSON cho POST /chat/completions. Người dùng phải thấy tên miền đích. Ứng dụng không được chuyển khóa của dịch vụ cũ sang dịch vụ mới.
