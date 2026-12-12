# Feature 039 — Nhà cung cấp AI cho web

- Khi vận hành cấp khóa Groq, OpenAI, Google Gemini hoặc OpenRouter từ kho bí mật, hệ thống PHẢI báo trạng thái cấu hình tương ứng. Web PHẢI cho phép chọn ngoại tuyến hoặc một nhà cung cấp đã cấu hình. Ngoại tuyến PHẢI là mặc định mỗi lần mở Trợ lý.
- Khi người dùng chọn dịch vụ và bấm gửi, hệ thống PHẢI chỉ chuyển câu hỏi hiện tại và hướng dẫn hệ thống đến endpoint được định trước của đúng dịch vụ. Giao diện PHẢI nêu bên nhận trước khi gửi.
- Khi khóa thiếu hoặc nhà cung cấp lỗi, hệ thống PHẢI mô tả vấn đề, giữ câu hỏi và cho phép chọn lại dịch vụ hoặc ngoại tuyến. Hệ thống chỉ PHẢI báo khóa đã cấu hình, không suy diễn rằng kết nối đã được kiểm tra.
- Khi nhận yêu cầu từ phiên web, máy chủ PHẢI xác thực tài khoản, chỉ nhận định danh nhà cung cấp đã biết và giữ hạn mức dùng chung. API key PHẢI ở máy chủ, không ghi vào SQLite, phản hồi, log hoặc mã trình duyệt.
- Khi nhà cung cấp trả lời, ứng dụng PHẢI hiển thị văn bản và nguồn. LLM không được thay dữ liệu, gọi công cụ hoặc trở thành nguồn canonical cho mục tiêu dinh dưỡng và luyện tập.
- Khi kiểm tra bản web, PHẢI kiểm tra đường đi Cài đặt → Trợ lý, chọn dịch vụ, gửi, lỗi, đổi dịch vụ và kiểm tra ngoại tuyến ở Chromium desktop/mobile.
