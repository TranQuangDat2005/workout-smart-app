# 041 — Nhập và sửa dữ liệu

- Khi người dùng gửi biểu mẫu không hợp lệ, ứng dụng phải giữ bản nháp, chỉ rõ trường cần sửa bằng tiếng Việt, mở phần bị gập và chuyển tiêu điểm đến trường lỗi. Không thay dữ liệu bằng 0 khi người dùng xóa một trường bắt buộc. Trường tùy chọn có ý nghĩa riêng khi để trống phải được giải thích.
- Khi chỉnh sửa lịch tập, số hiệp, số lần, thời lượng và thời gian nghỉ phải đáp ứng quy tắc lập lịch. Khi ghi hiệp phải có số lần hoặc thời gian phù hợp loại bài. Nếu không dùng tạ có thể bỏ trống. Các trường nâng cao không bắt buộc.
- Khi nhập số lượng, ứng dụng phải giữ đúng độ chính xác và chấp nhận dấu phẩy hoặc chấm trong các ô thập phân được hỗ trợ. Khi thay tỷ lệ dinh dưỡng phải có đủ mọi giá trị, tổng đúng 100%. Khi sửa một lượng thực phẩm, chỉ áp dụng sau khi xác nhận. Khi trừ kho phải kiểm tra tồn kho và bảo toàn thông tin không sửa. Ngày trống không được gây lỗi hiển thị.
- Khi đăng ký, trình duyệt và máy chủ phải thống nhất về email và mật khẩu mới. Các thao tác nhập khóa, máy chủ và tệp phải kiểm tra trước khi ghi. Không đổi khóa ngầm khi đổi nơi nhận dữ liệu.
- Khi quản trị dịch vụ, kiểm tra danh sách model, URL, khóa và hạn mức. Giữ khác biệt giữa 0 và hạn mức riêng để trống. Thao tác có thể làm mất dịch vụ cần làm rõ tác động. Không ghi đè thay đổi quản trị viên khác khi đang sửa cấu hình.
- Giữ nguyên quyền, luồng duyệt AI, lịch sử, dữ liệu cũ và cách đăng nhập hợp lệ. Kiểm thử với dữ liệu cô lập trước khi cập nhật bản cục bộ.
